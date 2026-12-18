import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
const priceId = Deno.env.get("STORYVERSE_PLUS_PRICE_ID");
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

async function stripe(path: string, params: URLSearchParams, idempotencyKey?: string) {
  if (!stripeKey) throw new Error("Stripe is not configured on the server.");
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded", ...(idempotencyKey ? {"Idempotency-Key": idempotencyKey} : {}) },
    body: params.toString(),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || "Stripe request failed.");
  return data;
}

async function currentUser(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  try {
    const user = await currentUser(req);
    if (!user) return reply({ error: "Log in to manage your membership." }, 401);
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "checkout") {
      if (!priceId) return reply({ error: "StoryVerse Plus is not configured yet. No payment was taken." }, 503);
      const { data: existing } = await admin.from("storyverse_subscriptions")
        .select("stripe_customer_id,status").eq("user_id", user.id).maybeSingle();
      if (existing?.status === "active" || existing?.status === "trialing") {
        return reply({ error: "You already have an active StoryVerse Plus membership. Use Manage membership instead." }, 409);
      }
      let customerId = existing?.stripe_customer_id;
      if (!customerId) {
        const cp = new URLSearchParams();
        cp.set("email", user.email || "");
        cp.set("metadata[supabase_user_id]", user.id);
        cp.set("metadata[app]", "StoryVerse");
        const customer = await stripe("customers", cp, "storyverse_customer_" + user.id);
        customerId = customer.id;
        const { error } = await admin.from("storyverse_subscriptions").upsert({
          user_id: user.id, stripe_customer_id: customerId, status: "inactive", updated_at: new Date().toISOString()
        });
        if (error) throw error;
      }
      const origin = Deno.env.get("APP_ORIGIN") || req.headers.get("origin") || "https://curtisweal-cmd.github.io/storyvs";
      const p = new URLSearchParams();
      p.set("mode", "subscription");
      p.set("customer", customerId);
      p.set("line_items[0][price]", priceId);
      p.set("line_items[0][quantity]", "1");
      p.set("success_url", origin + "/?membership=success");
      p.set("cancel_url", origin + "/?membership=cancelled");
      p.set("client_reference_id", user.id);
      p.set("metadata[supabase_user_id]", user.id);
      p.set("subscription_data[metadata][supabase_user_id]", user.id);
      p.set("subscription_data[billing_mode][type]", "flexible");
      // Tag this checkout flow for Stripe Dashboard comparison.
      const suffix = Array.from({length:8}, () => String.fromCharCode(97 + crypto.getRandomValues(new Uint8Array(1))[0] % 26)).join("");
      p.set("integration_identifier", "storyverse_plus_web_" + suffix);
      const session = await stripe("checkout/sessions", p, "storyverse_checkout_" + user.id + "_" + Math.floor(Date.now()/60000));
      return reply({ url: session.url });
    }

    if (action === "portal") {
      const { data: existing } = await admin.from("storyverse_subscriptions")
        .select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
      if (!existing?.stripe_customer_id) return reply({ error: "No billing profile was found yet." }, 404);
      const origin = Deno.env.get("APP_ORIGIN") || req.headers.get("origin") || "https://curtisweal-cmd.github.io/storyvs";
      const p = new URLSearchParams();
      p.set("customer", existing.stripe_customer_id);
      p.set("return_url", origin + "/?membership=managed");
      const session = await stripe("billing_portal/sessions", p, "storyverse_portal_" + user.id + "_" + Math.floor(Date.now()/60000));
      return reply({ url: session.url });
    }

    return reply({ error: "Unknown billing action." }, 400);
  } catch (e) {
    console.error("storyverse-billing:", (e as Error).message);
    return reply({ error: "Billing request failed. No payment was confirmed." }, 500);
  }
});
