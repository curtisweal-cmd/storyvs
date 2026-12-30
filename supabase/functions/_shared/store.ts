// The Storyvs store: what is sold, for how much, and whether it is open. Used by payments and storyverse-billing.
// The store is closed until the owner sets the Supabase secret STORE_OPEN to "yes". While it is closed only the owner's
// own account can check out, so one real purchase can be tested before anyone else can pay.
export const CURRENCY = "cad";
/** Prices are in cents. `live` is the price in the real Stripe account, `test` the one in the sandbox. */
export const PACKS = [
  { id: "starter", name: "Starter", credits: 30, price: 299, live: "price_1UsRi7Ro79W76r1Q0adO5C39", test: "price_1Uns7d2KtEohAknPcaHFSup7" },
  { id: "writer", name: "Writer", credits: 100, price: 799, best: true, live: "price_1UsRi8Ro79W76r1QlTANECSK", test: "price_1Uns7h2KtEohAknP4UskCl3t" },
  { id: "novelist", name: "Novelist", credits: 300, price: 1999, live: "price_1UsRi9Ro79W76r1Q1uirwFaZ", test: "price_1Uns7i2KtEohAknPcYmY4j5X" },
];
export const PLUS = { price: 699, live: "price_1UsRi1Ro79W76r1QqOQ3VG2p", test: "price_1Uo1NX2KtEohAknP4yTlWdxi" };
export type Mode = "live" | "test";
/** Which Stripe account a secret key belongs to, or null when it is no secret key at all. */
export const modeOf = (key: string): Mode | null => /^sk_live_[A-Za-z0-9]+$/.test(key) ? "live" : /^sk_test_[A-Za-z0-9]+$/.test(key) ? "test" : null;
export const storeOpen = (setting: string | undefined): boolean => /^(yes|on|true|1)$/i.test((setting || "").trim());
