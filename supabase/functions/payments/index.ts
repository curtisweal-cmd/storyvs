import { createClient } from "npm:@supabase/supabase-js@2";
import { CURRENCY, modeOf, PACKS, storeOpen } from "../_shared/store.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Read a secret no matter how its name is capitalized
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function verifyStripe(payload: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${payload}`)));
  return sigs.some((s) => safeEqual(s, expected));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const path = new URL(req.url).pathname.replace(/\/+$/, "");

  // Pack list for the app
  if (path.endsWith("/packs")) {
    // Checkout itself is made by storyverse-billing, which knows who is buying and refuses while the store is closed.
    const ready = !!env("STRIPE_WEBHOOK_SECRET") && !!modeOf(env("STRIPE_SECRET_KEY") || "");
    return json({ payments: ready, open: storeOpen(env("STORE_OPEN")), currency: CURRENCY, packs: PACKS.map(({ live: _l, test: _t, ...p }) => p) });
  }

  // Stripe tells us a payment went through
  if (path.endsWith("/stripe-webhook") && req.method === "POST") {
    const secret = env("STRIPE_WEBHOOK_SECRET");
    const payload = await req.text();
    if (!secret || !(await verifyStripe(payload, req.headers.get("Stripe-Signature") || "", secret))) {
      return new Response("bad signature", { status: 400 });
    }
    const ev = JSON.parse(payload);
    // A sandbox payment is not money. Once the live key is in, it must not add credits.
    if (modeOf(env("STRIPE_SECRET_KEY") || "") === "live" && ev.livemode !== true) return json({ received: true, ignored: "test payment" });
    if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
      const s = ev.data.object;
      if (s.payment_status === "paid" && s.mode === "payment") {
        const pack = PACKS.find((p) => p.id === s.metadata?.pack);
        const userId = s.metadata?.user_id || s.client_reference_id;
        const paidEnough = pack && (s.amount_total ?? 0) >= pack.price && (s.currency || CURRENCY) === CURRENCY;
        if (!userId || !UUID.test(userId)) console.error("payment with no StoryVerse account attached:", s.id);
        else if (pack && paidEnough) {
          const { error } = await admin.rpc("sv_add_purchase", {
            p_session: s.id, p_user: userId, p_pack: pack.id, p_credits: pack.credits,
            p_amount: s.amount_total ?? pack.price, p_currency: s.currency || CURRENCY,
          });
          if (error) {
            console.error("add purchase:", error.message);
            if (error.code !== "23503") return new Response("retry", { status: 500 }); // 23503 = no such account, don't retry
          }
        }
      }
    }
    return json({ received: true });
  }

  return json({ error: "Not found." }, 404);
});
