import { createClient } from "npm:@supabase/supabase-js@2";

// Read a secret no matter how its name is capitalized or spaced.
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
// The membership webhook has its own signing secret. STRIPE_WEBHOOK_SECRET belongs to the credit-pack webhook (payments function).
const secret = (env("STRIPE_BILLING_WEBHOOK_SECRET") || "").trim();
const encoder = new TextEncoder();

function hex(bytes: Uint8Array) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function verify(raw: string, header: string) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2)));
  const timestamp = parts.t;
  const signatures = header.split(",").map((p) => p.trim()).filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + raw))));
  return signatures.some((s) => {
    if (s.length !== digest.length) return false;
    let r = 0;
    for (let i = 0; i < s.length; i++) r |= s.charCodeAt(i) ^ digest.charCodeAt(i);
    return r === 0;
  });
}
function iso(unix: number | null | undefined) {
  return unix ? new Date(unix * 1000).toISOString() : null;
}
async function upsertSubscription(sub: any) {
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customer) return;
  const { data: row } = await admin.from("storyverse_subscriptions")
    .select("user_id").eq("stripe_customer_id", customer).maybeSingle();
  const userId = row?.user_id || sub.metadata?.supabase_user_id;
  if (!userId) {
    console.error("Subscription has no matching StoryVerse user", sub.id);
    return;
  }
  const price = sub.items?.data?.[0]?.price?.id || null;
  const { error } = await admin.from("storyverse_subscriptions").upsert({
    user_id: userId,
    stripe_customer_id: customer,
    stripe_subscription_id: sub.id,
    stripe_price_id: price,
    status: sub.status || "inactive",
    // Newer Stripe API versions keep the billing period on the subscription item.
    current_period_start: iso(sub.items?.data?.[0]?.current_period_start ?? sub.current_period_start),
    current_period_end: iso(sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end),
    cancel_at_period_end: !!sub.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  if (!await verify(raw, req.headers.get("Stripe-Signature") || "")) {
    console.error("Bad Stripe signature. Secret set:", !!secret, "| looks like whsec_:", secret.startsWith("whsec_"), "| length:", secret.length);
    return new Response("Invalid signature", { status: 400 });
  }
  const event = JSON.parse(raw);
  const { error: insertError } = await admin.from("storyverse_billing_events").insert({
    stripe_event_id: event.id, event_type: event.type, handled: false
  });
  if (insertError?.code === "23505") {
    const { data: prior } = await admin.from("storyverse_billing_events")
      .select("handled").eq("stripe_event_id", event.id).maybeSingle();
    if (prior?.handled) return new Response("Already processed", { status: 200 });
    // An earlier attempt recorded the event but failed before completion; retry it.
  } else if (insertError) {
    console.error("Could not record Stripe event", insertError);
    return new Response("Webhook storage error", { status: 500 });
  }

  try {
    const obj = event.data?.object;
    if (event.type === "checkout.session.completed" && obj?.mode === "subscription" && obj?.subscription) {
      const subId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription.id;
      const r = await fetch("https://api.stripe.com/v1/subscriptions/" + subId, {
        headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY") }
      });
      if (!r.ok) throw new Error("Could not retrieve the completed subscription.");
      await upsertSubscription(await r.json());
    } else if (event.type.startsWith("customer.subscription.") && obj?.id) {
      const r = await fetch("https://api.stripe.com/v1/subscriptions/" + obj.id, {
        headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY") }
      });
      if (!r.ok) throw new Error("Could not retrieve the current subscription state (" + r.status + ").");
      await upsertSubscription(await r.json());
    } else if (event.type === "invoice.paid" && obj?.customer) {
      const { data: row } = await admin.from("storyverse_subscriptions")
        .select("user_id,stripe_subscription_id").eq("stripe_customer_id", obj.customer).maybeSingle();
      if (row?.stripe_subscription_id) {
        const r = await fetch("https://api.stripe.com/v1/subscriptions/" + row.stripe_subscription_id, {
          headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY") }
        });
        if (r.ok) await upsertSubscription(await r.json());
      }
    } else if (event.type === "invoice.payment_failed" && obj?.customer) {
      await admin.from("storyverse_subscriptions").update({ status: "past_due", updated_at: new Date().toISOString() })
        .eq("stripe_customer_id", obj.customer);
    }
    // Risk events are recorded for review; they do not silently erase a paid entitlement.
    await admin.from("storyverse_billing_events").update({ handled: true, note: "Processed " + event.type })
      .eq("stripe_event_id", event.id);
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("Webhook handler failed", event.id, (e as Error).message);
    await admin.from("storyverse_billing_events").update({ note: "Processing failed; Stripe will retry." })
      .eq("stripe_event_id", event.id);
    return new Response("Webhook processing failed", { status: 500 });
  }
});
