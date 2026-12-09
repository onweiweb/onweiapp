// Hidden anti-bot field on the waitlist and contact forms. Its name must mean
// nothing to browser autofill or password managers: it used to be "company",
// and Chrome on Android filled it from saved addresses, so real signups were
// silently thrown away as bots (Dec 2026).
export const HONEYPOT_FIELD = "owhp";

/** True when the hidden field was filled. Logs the hit (never the value). */
export function isHoneypotHit(value: unknown, form: string): boolean {
  const hit = typeof value === "string" && value.trim() !== "";
  if (hit) console.warn(`[honeypot] ${form} submission dropped as a bot`);
  return hit;
}
