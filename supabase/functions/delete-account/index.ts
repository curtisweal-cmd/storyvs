import { createClient } from "npm:@supabase/supabase-js@2";

// Deletes the account of the person who asks, for good. It takes a valid sign-in, their password and the word DELETE.
// Files go first: if that fails nothing else is touched, and they can try again. Deleting the user then takes every
// row that belongs to them, because those tables are tied to the account.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const make = (key: string) => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get(key)!, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = make("SUPABASE_SERVICE_ROLE_KEY");
/** Every folder is named after the person. The shared Google audio is not in one and is cleared by age. */
const BUCKETS = ["art", "covers", "narrations"];

async function deleteFiles(user: string) {
  for (const name of BUCKETS) {
    const bucket = admin.storage.from(name);
    for (let round = 0; ; round++) {
      const { data, error } = await bucket.list(user, { limit: 1000 });
      if (error) throw new Error(`${name}: ${error.message}`);
      if (!data?.length) break;
      if (round === 20) throw new Error(`${name}: files are still there`);
      const gone = await bucket.remove(data.map((f: { name: string }) => `${user}/${f.name}`));
      if (gone.error) throw new Error(`${name}: ${gone.error.message}`);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await admin.auth.getUser(token);
  const user = data?.user;
  if (!user?.email) return json({ error: "Log in first." }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  if (b?.confirm !== "DELETE" || typeof b.password !== "string" || !b.password) return json({ error: "Type your password and the word DELETE." }, 400);

  // A phone left open is not enough: the password has to be right too.
  const { data: again, error: wrong } = await make("SUPABASE_ANON_KEY").auth.signInWithPassword({ email: user.email, password: b.password });
  if (wrong || again?.user?.id !== user.id) {
    return wrong && wrong.status === 429 ? json({ error: "Too many tries. Wait a few minutes." }, 429) : json({ error: "That password did not match. Nothing was deleted." }, 403);
  }
  try {
    const { data: owner, error: ownerError } = await admin.from("admins").select("user_id").eq("user_id", user.id).limit(1);
    if (ownerError) throw new Error("admins: " + ownerError.message);
    if (owner?.length) return json({ error: "The owner's account can't be deleted here." }, 403);
    // A membership would go on charging after the account is gone.
    const { data: plus, error: plusError } = await admin.from("storyverse_subscriptions").select("status,stripe_subscription_id").eq("user_id", user.id).limit(1);
    if (plusError) throw new Error("membership: " + plusError.message);
    if (plus?.some((p: { status: string; stripe_subscription_id: string | null }) => p.stripe_subscription_id && !["canceled", "inactive", "incomplete_expired"].includes(p.status))) {
      return json({ error: "Cancel your Plus membership first, so it stops charging you. Then delete your account." }, 409);
    }
    await deleteFiles(user.id);
    const traces = await admin.rpc("sv_forget_person", { p_user: user.id });
    if (traces.error) throw new Error("sv_forget_person: " + traces.error.message);
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw new Error("deleteUser: " + error.message);
  } catch (e) {
    console.error("delete-account failed:", (e as Error).message);
    return json({ error: "Your account was not fully deleted. Try again in a minute, or write to storyvssd@gmail.com and we will finish it." }, 502);
  }
  console.log("delete-account: one account deleted");
  return json({ deleted: true });
});
