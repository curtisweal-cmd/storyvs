import { createClient } from "npm:@supabase/supabase-js@2";

// Reads a secret however its name is capitalised.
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

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// The one trusted price list. Mirrors PACKS in the payments function so the two
// shops can never disagree on price or credits.
const PACKS = [
  { id: "starter", name: "Starter", credits: 30, price: 299 },
  { id: "writer", name: "Writer", credits: 100, price: 799 },
  { id: "novelist", name: "Novelist", credits: 300, price: 1999 },
];
const CURRENCY = "CAD";

const PAYPAL_ENV = (env("PAYPAL_ENV") || "sandbox").toLowerCase();
export const API = PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const APP_URL = (env("APP_URL") || "https://curtisweal-cmd.github.io/storyvs").replace(/\/+$/, "");

// Derives the user from the Supabase session. Never trusts a body userId.
async function currentUser(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user || null;
}

async function paypalToken() {
  const id = env("PAYPAL_CLIENT_ID");
  const secret = env("PAYPAL_CLIENT_SECRET");
  if (!id || !secret) throw new Error("PayPal is not configured on the server.");
  const r = await fetch(API + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(id + ":" + secret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) throw new Error("Could not authenticate with PayPal.");
  return data.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  try {
    const user = await currentUser(req);
    if (!user) return reply({ error: "Log in to buy credits." }, 401);

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "packs") {
      return reply({ enabled: !!env("PAYPAL_CLIENT_ID"), currency: CURRENCY, packs: PACKS });
    }

    if (action === "checkout") {
      // The package is looked up server-side. A submitted pack id that is not on
      // the trusted list is rejected rather than priced from the request.
      const pack = PACKS.find((p) => p.id === body?.pack);
      if (!pack) return reply({ error: "Unknown credit pack." }, 400);

      const token = await paypalToken();
      const r = await fetch(API + "/v2/checkout/orders", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            amount: { currency_code: CURRENCY, value: (pack.price / 100).toFixed(2) },
            custom_id: user.id,
            description: "StoryVerse " + pack.name + " credits",
          }],
          payment_source: {
            paypal: {
              experience_context: {
                return_url: APP_URL + "/?paypal=success",
                cancel_url: APP_URL + "/?paypal=cancelled",
                user_action: "PAY_NOW",
              },
            },
          },
        }),
      });
      const order = await r.json().catch(() => ({}));
      if (!r.ok || !order?.id) {
        console.error("paypal order:", JSON.stringify(order));
        return reply({ error: "Could not start PayPal checkout." }, 502);
      }

      // Record the order as pending before checkout proceeds.
      const { data: rowId, error } = await admin.rpc("sv_open_paypal_order", {
        p_paypal_order_id: order.id,
        p_user: user.id,
        p_pack: pack.id,
        p_credits: pack.credits,
        p_amount: pack.price,
        p_currency: CURRENCY.toLowerCase(),
      });
      if (error) {
        console.error("open paypal order:", error.message);
        return reply({ error: "Could not record the PayPal order." }, 500);
      }

      return reply({
        id: order.id,
        order_row: rowId,
        url: order?.links?.find((l: { rel?: string; href?: string }) => l.rel === "payer-action")?.href || null,
      });
    }

    return reply({ error: "Unknown PayPal action." }, 400);
  } catch (e) {
    console.error("paypal-checkout:", (e as Error).message);
    return reply({ error: "PayPal request failed. No payment was confirmed." }, 500);
  }
});
