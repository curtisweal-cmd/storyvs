import { createClient } from "npm:@supabase/supabase-js@2";

function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const PAYPAL_ENV = (env("PAYPAL_ENV") || "sandbox").toLowerCase();
const API = PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

async function paypalToken() {
  const id = env("PAYPAL_CLIENT_ID");
  const secret = env("PAYPAL_CLIENT_SECRET");
  if (!id || !secret) throw new Error("PayPal is not configured.");
  const r = await fetch(API + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(id + ":" + secret), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) throw new Error("Could not authenticate with PayPal.");
  return data.access_token as string;
}

// Verifies the webhook really came from PayPal, using the webhook id issued in
// the PayPal dashboard. A signature that does not verify is rejected outright.
async function verify(raw: string, headers: Headers) {
  const webhookId = env("PAYPAL_WEBHOOK_ID");
  if (!webhookId) return false;
  const token = await paypalToken();
  let event: unknown;
  try { event = JSON.parse(raw); } catch { return false; }

  const r = await fetch(API + "/v1/notifications/verify-webhook-signature", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      auth_algo: headers.get("paypal-auth-algo"),
      cert_url: headers.get("paypal-cert-url"),
      transmission_id: headers.get("paypal-transmission-id"),
      transmission_sig: headers.get("paypal-transmission-sig"),
      transmission_time: headers.get("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });
  const data = await r.json().catch(() => ({}));
  return data?.verification_status === "SUCCESS";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();

  if (!(await verify(raw, req.headers))) {
    console.error("Bad PayPal signature.");
    return new Response("Invalid signature", { status: 400 });
  }

  let event: { id?: string; event_type?: string; resource?: Record<string, unknown> };
  try { event = JSON.parse(raw); } catch { return new Response("Bad payload", { status: 400 }); }

  try {
    // Capture completed is the only event that means money actually moved.
    if (event?.event_type === "PAYMENT.CAPTURE.COMPLETED") {
      const capture = (event.resource || {}) as Record<string, unknown>;
      const orderId = (capture.supplementary_data as { related_ids?: { order_id?: string } } | undefined)
        ?.related_ids?.order_id;
      const captureId = typeof capture.id === "string" ? capture.id : undefined;

      if (!orderId) {
        console.error("PayPal capture with no related order id", event?.id);
        return new Response("ok", { status: 200 });
      }

      // The current pending order row is the only source of truth for the user,
      // the pack and the expected amount. Nothing is read from the payload.
      const { data: row } = await admin
        .from("paypal_orders")
        .select("user_id, pack_id, credits, amount_cents, currency, credited")
        .eq("paypal_order_id", orderId)
        .maybeSingle();

      if (!row) {
        console.error("PayPal capture with no matching order row", orderId);
        return new Response("ok", { status: 200 });
      }
      if (row.credited) return new Response("Already processed", { status: 200 });

      // Fetch the order from PayPal itself. The capture payload's custom_id is
      // not reliably present, and PayPal's own record is the authority on what
      // was bought and for how much.
      const token = await paypalToken();
      const orderRes = await fetch(API + "/v2/checkout/orders/" + encodeURIComponent(orderId), {
        headers: { Authorization: "Bearer " + token },
      });
      if (!orderRes.ok) {
        console.error("Could not fetch PayPal order", orderId, orderRes.status);
        return new Response("retry", { status: 500 });
      }
      const order = await orderRes.json().catch(() => ({}));
      const unit = order?.purchase_units?.[0];
      const paidUser = typeof unit?.custom_id === "string" ? unit.custom_id : undefined;
      const paidValue = Number(unit?.amount?.value);
      const paidCurrency = String(unit?.amount?.currency_code || "").toUpperCase();

      // Three independent checks. Any disagreement means no credit, and a 200 so
      // PayPal stops retrying a delivery that will never be valid.
      if (!paidUser || paidUser !== row.user_id) {
        console.error("PayPal order belongs to a different account", orderId);
        return new Response("ok", { status: 200 });
      }
      if (!Number.isFinite(paidValue) || Math.round(paidValue * 100) !== row.amount_cents) {
        console.error("PayPal amount mismatch", orderId, paidValue, row.amount_cents);
        return new Response("ok", { status: 200 });
      }
      if (paidCurrency !== String(row.currency).toUpperCase()) {
        console.error("PayPal currency mismatch", orderId, paidCurrency, row.currency);
        return new Response("ok", { status: 200 });
      }

      const { error } = await admin.rpc("sv_credit_paypal_order", {
        p_paypal_order_id: orderId,
        p_paypal_capture_id: captureId,
        p_user: row.user_id,
        p_pack: row.pack_id,
        p_credits: row.credits,
        p_amount: row.amount_cents,
        p_currency: row.currency,
      });

      if (error) {
        console.error("credit paypal order:", error.message, error.code);
        // 23503 = no such account. Permanent, so acknowledge rather than retry.
        if (error.code === "23503") return new Response("ok", { status: 200 });
        return new Response("retry", { status: 500 });
      }
    }

    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("paypal-webhook failed", event?.id, (e as Error).message);
    return new Response("Webhook processing failed", { status: 500 });
  }
});
