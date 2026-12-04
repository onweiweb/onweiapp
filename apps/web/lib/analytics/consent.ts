// The visitor's cookie choice for ads (Meta pixel). Stored in a first-party
// cookie for a year so the bar doesn't come back on every visit. PostHog is
// cookieless and doesn't need this. Owner decision 2026-12-04: the pixel is on
// unless the visitor declines (opt-in hid most ad visits from Meta).

export type CookieChoice = "granted" | "denied";

export const CONSENT_COOKIE = "onwei_cookie_choice";
export const CONSENT_EVENT = "onwei:cookie-choice";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The saved choice, or null when the visitor hasn't chosen yet. */
export function readCookieChoice(): CookieChoice | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=(granted|denied)`),
  );
  return (match?.[1] as CookieChoice | undefined) ?? null;
}

/** Saves the choice and tells the page (pixel, bar) right away. */
export function saveCookieChoice(choice: CookieChoice): void {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${ONE_YEAR}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
}

/** Forgets the choice so the bar shows again (privacy page link). */
export function resetCookieChoice(): void {
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: null }));
}

/** On unless the visitor chose Decline. */
export function adsAllowed(): boolean {
  return readCookieChoice() !== "denied";
}
