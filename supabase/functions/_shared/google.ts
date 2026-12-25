// Google may use what its free plan is sent, and people there may read it. A key looks the same on both plans,
// so the owner says when billing is on with the setting GOOGLE_PAID_PLAN = yes. Until then no text goes to Google.
export const googleAllowed = (setting: string | undefined): boolean => /^(yes|on|true|1)$/i.test((setting || "").trim());
