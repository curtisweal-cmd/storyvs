// Alerts on the owner's own phone, sent by Storyvs itself (Web Push). No texting service and no bill.
// The signing key is made here the first time it is needed and stays in a table only the server can read.
// The words are encrypted for that one phone (RFC 8291), so the delivery service cannot read them.
const enc = new TextEncoder();
export const b64 = (bytes: ArrayBuffer | Uint8Array): string => btoa(String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const EC = { name: "ECDH", namedCurve: "P-256" }, SIGN = { name: "ECDSA", namedCurve: "P-256" };

export type Phone = { endpoint: string; p256dh: string; auth: string };
export type Key = { public_key: string; private_jwk: JsonWebKey };
export type Alert = { title: string; body: string; tag?: string; url?: string };

export async function newKey(): Promise<Key> {
  const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]) as CryptoKeyPair;
  return { public_key: b64(await crypto.subtle.exportKey("raw", pair.publicKey)), private_jwk: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}

/** What a browser hands over when the owner turns alerts on, or null when it is not one. */
export function cleanPhone(raw: unknown): Phone | null {
  const r = (raw || {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  try {
    const endpoint = new URL(String(r.endpoint)), p256dh = String(r.keys?.p256dh || ""), auth = String(r.keys?.auth || "");
    if (endpoint.protocol !== "https:" || endpoint.href.length > 1000 || !/^(fcm\.googleapis\.com|.+\.push\.services\.mozilla\.com|.+\.push\.apple\.com|.+\.notify\.windows\.com|.+\.push\.samsungosp\.com)$/.test(endpoint.hostname)) return null;
    if (unb64(p256dh).length !== 65 || unb64(auth).length !== 16) return null;
    return { endpoint: endpoint.href, p256dh, auth };
  } catch { return null; }
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, secret: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

export async function sealed(text: string, phone: Phone): Promise<Uint8Array<ArrayBuffer>> {
  const theirs = unb64(phone.p256dh), pair = await crypto.subtle.generateKey(EC, true, ["deriveBits"]) as CryptoKeyPair;
  const ours = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(phone.auth), shared, join(enc.encode("WebPush: info\0"), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

export async function signed(endpoint: string, key: Key): Promise<string> {
  const part = (value: unknown) => b64(enc.encode(JSON.stringify(value)));
  const claim = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://storyvs.ca" });
  const secret = await crypto.subtle.importKey("jwk", key.private_jwk, SIGN, false, ["sign"]);
  return `vapid t=${claim}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, secret, enc.encode(claim)))}, k=${key.public_key}`;
}

/** "sent", "gone" when that phone turned alerts off, or "failed". */
export async function sendTo(phone: Phone, key: Key, alert: Alert, send: typeof fetch = fetch): Promise<"sent" | "gone" | "failed"> {
  try {
    const response = await send(phone.endpoint, {
      method: "POST", body: await sealed(JSON.stringify(alert), phone), signal: AbortSignal.timeout(8000),
      headers: { authorization: await signed(phone.endpoint, key), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: "high" },
    });
    if (response.ok) return "sent";
    console.warn("A phone alert was not taken:", response.status);
    return response.status === 404 || response.status === 410 ? "gone" : "failed";
  } catch (error) { console.warn("A phone alert was not sent:", (error as Error).message); return "failed"; }
}

const line = (value: unknown, max: number) => String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
/** The timer's news, in words. Names come from other people, so they are only ever shown as plain text. */
export function eventAlert(raw: unknown): Alert | null {
  const event = (raw || {}) as Record<string, unknown>;
  const id = line(event.id, 40), who = line(event.name, 40) || "Someone", book = line(event.title, 60);
  const many = (value: unknown, one: string, more = one + "s") => { const n = Math.max(0, Math.floor(Number(value) || 0)); return `${n} ${n === 1 ? one : more}`; };
  switch (event.kind) {
    case "signin": return { title: "Someone signed in", body: `${who} just signed in to Storyvs.`, tag: "signin-" + id, url: "./" };
    case "joined": return { title: "Someone new joined", body: `${who} just made a Storyvs account.`, tag: "joined-" + id, url: "./" };
    case "comment": return { title: `${who} wrote something`, body: line(event.text, 140) || "Tap to see it.", tag: "comment-" + id, url: "./?page=community" };
    case "reader": return { title: Number(event.count) > 1 ? "You have new readers" : "You have a new reader", body: `${many(event.count, "new person", "new people")} opened ${book || "one of your stories"}.`, tag: "reader-" + id, url: "./" };
    case "stopped": return { title: "A bot run failed", body: `${book || "A book"}: ${line(event.reason, 140) || "it stopped and is waiting for you."}`, tag: "stopped-" + id, url: "./?page=bots" };
    case "money": return { title: "The bots are out of AI money", body: "They stopped for now and carry on by themselves when it resets. Every finished chapter is saved.", tag: "money-" + id, url: "./?page=bots" };
    case "recap": return { title: "Your Storyvs week", body: `${many(event.chapters, "bot chapter")}, ${many(event.readers, "reader")}, ${many(event.comments, "comment")}, ${many(event.joined, "new account")}.`, tag: "recap-" + id, url: "./" };
  }
  return null;
}

// deno-lint-ignore no-explicit-any
type Db = any;
export async function alertKey(db: Db): Promise<Key> {
  const read = async () => { const { data, error } = await db.from("owner_alert_key").select("public_key,private_jwk").eq("id", 1).maybeSingle(); if (error) throw new Error("Could not read the alert key: " + error.message); return data as Key | null; };
  const had = await read();
  if (had) return had;
  const { error } = await db.from("owner_alert_key").upsert({ id: 1, ...await newKey() }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error("Could not save the alert key: " + error.message);
  const made = await read();
  if (!made) throw new Error("Could not make the alert key.");
  return made;
}

/** Tells every phone the owner turned on. It never throws, so it can never stop a batch. Returns how many took it. */
export async function alertOwner(db: Db, alert: Alert, send: typeof fetch = fetch): Promise<number> {
  try {
    const { data, error } = await db.from("owner_alert_phones").select("endpoint,p256dh,auth").limit(10);
    if (error || !data?.length) return 0;
    const key = await alertKey(db);
    const answers = await Promise.all((data as Phone[]).map(async (phone) => {
      const answer = await sendTo(phone, key, alert, send);
      if (answer === "gone") await db.from("owner_alert_phones").delete().eq("endpoint", phone.endpoint);
      return answer;
    }));
    return answers.filter((answer) => answer === "sent").length;
  } catch (error) { console.warn("The phone alert failed:", (error as Error).message); return 0; }
}
