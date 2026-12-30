import { createClient } from "npm:@supabase/supabase-js@2";
import { CURRENCY, modeOf, PACKS, PLUS, storeOpen } from "../_shared/store.ts";

// Read a secret no matter how its name is capitalized or spaced.
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const stripeKey = (env("STRIPE_SECRET_KEY") || "").replace(/[^A-Za-z0-9_]/g, "");
const mode = modeOf(stripeKey);
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
// Where Stripe sends people back to (the full app address, including /storyvs).
const APP_URL = (env("APP_URL") || "https://storyvs.ca").replace(/\/+$/, "");

async function stripe(path: string, params: URLSearchParams, idempotencyKey?: string) {
  if (!/^sk_(test|live)_[A-Za-z0-9]+$/.test(stripeKey)) throw new Error("Stripe secret key is missing or malformed. Update STRIPE_SECRET_KEY in Supabase Edge Function secrets using the full Stripe secret key (sk_test_… or sk_live_…). No payment was taken.");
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

    if (action === "checkout" || action === "buy_pack") {
      if (!mode) return reply({ error: "Payments are not set up yet. No payment was taken." }, 503);
      // Closed: the owner alone may check out, to test it.
      if (!storeOpen(env("STORE_OPEN"))) {
        const { data: owner } = await admin.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
        if (!owner) return reply({ error: "Payments are not open yet. No payment was taken." }, 503);
      }
    }

    // The server picks the price from the pack's name, so nobody can send their own.
    if (action === "buy_pack") {
      const pack = PACKS.find((item) => item.id === body?.pack);
      if (!pack) return reply({ error: "That credit pack does not exist." }, 400);
      const p = new URLSearchParams();
      p.set("mode", "payment");
      p.set("line_items[0][price]", pack[mode!]);
      p.set("line_items[0][quantity]", "1");
      if (user.email) p.set("customer_email", user.email);
      p.set("client_reference_id", user.id);
      p.set("metadata[user_id]", user.id);
      p.set("metadata[pack]", pack.id);
      p.set("payment_intent_data[metadata][user_id]", user.id);
      p.set("payment_intent_data[metadata][pack]", pack.id);
      p.set("success_url", APP_URL + "/?credits=success");
      p.set("cancel_url", APP_URL + "/?credits=cancelled");
      const session = await stripe("checkout/sessions", p);
      return reply({ url: session.url });
    }

    if (action === "checkout") {
      const priceId = PLUS[mode!];
      // Verify the configured Stripe Price is exactly CAD $6.99 billed monthly.
      const priceResponse = await fetch("https://api.stripe.com/v1/prices/" + encodeURIComponent(priceId), {
        headers: { Authorization: "Bearer " + stripeKey },
      });
      const configuredPrice = await priceResponse.json().catch(() => ({}));
      if (!priceResponse.ok || !configuredPrice.active ||
          configuredPrice.currency !== CURRENCY || configuredPrice.unit_amount !== PLUS.price ||
          configuredPrice.recurring?.interval !== "month" ||
          (configuredPrice.recurring?.interval_count ?? 1) !== 1) {
        return reply({ error: "Storyvs Plus test price is missing or does not match CAD $6.99/month. No payment was taken." }, 503);
      }
      const { data: existing } = await admin.from("storyverse_subscriptions")
        .select("stripe_customer_id,status").eq("user_id", user.id).maybeSingle();
      if (existing?.status === "active" || existing?.status === "trialing") {
        return reply({ error: "You already have an active Storyvs Plus membership. Use Manage membership instead." }, 409);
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
      const origin = APP_URL;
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
      const session = await stripe("checkout/sessions", p, "storyverse_checkout_" + user.id + "_" + Math.floor(Date.now()/60000));
      return reply({ url: session.url });
    }

    if (action === "portal") {
      const { data: existing } = await admin.from("storyverse_subscriptions")
        .select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
      if (!existing?.stripe_customer_id) return reply({ error: "No billing profile was found yet." }, 404);
      const origin = APP_URL;
      const p = new URLSearchParams();
      p.set("customer", existing.stripe_customer_id);
      p.set("return_url", origin + "/?membership=managed");
      const session = await stripe("billing_portal/sessions", p, "storyverse_portal_" + user.id + "_" + Math.floor(Date.now()/60000));
      return reply({ url: session.url });
    }

    return reply({ error: "Unknown billing action." }, 400);
  } catch (e) {
    const message = (e as Error).message || "Billing request failed.";
    console.error("storyverse-billing:", message);
    if (/Stripe secret key is missing or malformed/i.test(message)) return reply({ error: message }, 503);
    return reply({ error: "Billing request failed. No payment was confirmed." }, 500);
  }
});
