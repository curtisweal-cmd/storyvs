// Runs delete-account against a stand-in Supabase that writes down every step it is asked for.
const g = globalThis as any; let handler: (r: Request) => Promise<Response>, steps: string[], w: any;
g.Deno = { env: { get: (k: string) => k }, serve: (h: any) => { handler = h; } };
const reset = (o = {}) => { steps = []; w = { files: { art: 2, covers: 1, narrations: 0 }, pass: "right", owner: false, plus: [], failAt: "", ...o }; };
g.CREATE = (_u: string, key: string) => ({
  auth: {
    getUser: async (t: string) => ({ data: { user: t === "good" ? { id: "u1", email: "a@x" } : null } }),
    signInWithPassword: async ({ password }: any) => { if (key !== "SUPABASE_ANON_KEY") throw new Error("password checked with the wrong key"); return password === w.pass ? { data: { user: { id: "u1" } }, error: null } : { data: {}, error: { status: 400 } }; },
    admin: { deleteUser: async (id: string) => { if (w.failAt === "user") return { error: { message: "x" } }; steps.push("user " + id); return { error: null }; } },
  },
  from: (t: string) => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: t === "admins" ? (w.owner ? [{}] : []) : w.plus, error: null }) }) }) }),
  rpc: async (n: string, a: any) => { steps.push(n + " " + a.p_user); return { error: null }; },
  storage: { from: (b: string) => ({
    list: async (d: string) => w.failAt === b ? { error: { message: "down" } } : { data: Array.from({ length: w.files[b] }, (_, i) => ({ name: i + ".x" })), error: null, d },
    remove: async (p: string[]) => { if (p.some((x) => !x.startsWith("u1/"))) throw new Error("wrong folder"); steps.push(`${b} ${p.length}`); w.files[b] = 0; return { error: null }; } }) },
});
await import("./fn.ts");
const ask = async (body: unknown, token = "good") => { const r = await handler(new Request("http://x", { method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify(body) })); return { s: r.status, b: await r.json() }; };
let bad = 0; const ok = (c: boolean, t: string) => { console.log((c ? "ok  " : "FAILED ") + t); if (!c) bad++; };
const full = { password: "right", confirm: "DELETE" };
reset(); let r = await ask(full, "none"); ok(r.s === 401 && !steps.length, "nobody signed in: nothing happens");
reset(); r = await ask({ password: "right" }); ok(r.s === 400 && !steps.length, "without the word DELETE nothing happens");
reset(); r = await ask({ ...full, password: "wrong" }); ok(r.s === 403 && !steps.length, "a wrong password deletes nothing");
reset({ owner: true }); r = await ask(full); ok(r.s === 403 && !steps.length, "the owner's account is refused");
reset({ plus: [{ status: "active", stripe_subscription_id: "sub" }] }); r = await ask(full); ok(r.s === 409 && !steps.length, "a paid membership has to be cancelled first");
reset({ plus: [{ status: "active", stripe_subscription_id: null }] }); r = await ask(full); ok(r.s === 200, "a free beta membership is no obstacle");
reset({ failAt: "covers" }); r = await ask(full); ok(r.s === 502 && !steps.some((x) => /^user|forget/.test(x)), "if files cannot be removed the account stays, to try again");
reset({ failAt: "user" }); r = await ask(full); ok(r.s === 502 && !r.b.deleted, "it never says deleted when it is not");
reset(); r = await ask(full); ok(r.b.deleted === true && steps.join() === "art 2,covers 1,sv_forget_person u1,user u1", "files, traces, then the account");
if (bad) process.exit(1);
