import { createClient } from "npm:@supabase/supabase-js@2";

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

// Credit packs. Prices are in cents (CAD).
// Each pack has a Stripe Payment Link (test mode for now).
const PACKS = [
  { id: "starter", name: "Starter", credits: 30, price: 299, link: "plink_1Uns7r2KtEohAknPL1RWmExd", url: "https://buy.stripe.com/test_6oU5kwaPu0w1eke4vW8Ra00" },
  { id: "writer", name: "Writer", credits: 100, price: 799, best: true, link: "plink_1Uns7s2KtEohAknPWF9JBPW0", url: "https://buy.stripe.com/test_3cIcMY2iYceJ4JEfaA8Ra01" },
  { id: "novelist", name: "Novelist", credits: 300, price: 1999, link: "plink_1Uns7s2KtEohAknP4UnO0AD1", url: "https://buy.stripe.com/test_3cI00cbTy5Ql1xs7I88Ra02" },
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENCY = "cad";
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
    const livePayments = !!env("STRIPE_WEBHOOK_SECRET") && PACKS.every((p) => !p.url.includes("/test_"));
    return json({ payments: livePayments, currency: CURRENCY, packs: livePayments ? PACKS.map(({ link: _l, ...p }) => p) : [] });
  }

  // Stripe tells us a payment went through
  if (path.endsWith("/stripe-webhook") && req.method === "POST") {
    const secret = env("STRIPE_WEBHOOK_SECRET");
    const payload = await req.text();
    if (!secret || !(await verifyStripe(payload, req.headers.get("Stripe-Signature") || "", secret))) {
      return new Response("bad signature", { status: 400 });
    }
    const ev = JSON.parse(payload);
    if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
      const s = ev.data.object;
      if (s.payment_status === "paid") {
        const pack = PACKS.find((p) => p.link === s.payment_link) || PACKS.find((p) => p.id === s.metadata?.pack);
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
