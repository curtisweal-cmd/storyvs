// Texts the owner's phone when a bot's chapters are ready. It stays quiet until all four secrets are added in Supabase:
// TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and OWNER_PHONE. Nothing here can stop or change a batch.
const env = (name: string): string => (globalThis as unknown as { Deno?: { env: { get(name: string): string | undefined } } }).Deno?.env.get(name)?.trim() || "";

export function readyText(title: string, first: number, last: number, inBook: boolean): string {
  const name = title.replace(/\s+/g, " ").trim().slice(0, 60) || "Your book";
  const which = first === last ? `chapter ${first}` : `chapters ${first} to ${last}`;
  // Plain letters only, so it stays a cheap text.
  return `Storyvs: ${name}, ${which} ${inBook ? "ready to read. Nothing is published." : "waiting for your approval."} https://storyvs.ca/?page=bots`
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e]/g, "");
}

export async function textOwner(message: string, send: typeof fetch = fetch): Promise<boolean> {
  const sid = env("TWILIO_ACCOUNT_SID"), token = env("TWILIO_AUTH_TOKEN"), from = env("TWILIO_FROM"), to = env("OWNER_PHONE");
  if (!sid || !token || !from || !to) return false;
  try {
    const response = await send(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST", headers: { authorization: "Basic " + btoa(`${sid}:${token}`), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: from, Body: message }), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) console.warn("The ready text was not sent:", response.status);
    return response.ok;
  } catch (error) { console.warn("The ready text was not sent:", (error as Error).message); return false; }
}
