/**
 * Which sign-in codes are switched on (admin Settings > Sign-in codes, owner
 * 2026-12-12). Staff turn one off when its provider is failing, for example
 * WhatsApp hitting Meta's spam limit. At least one always stays on.
 */
export type SignInChannel = "EMAIL" | "SMS" | "WHATSAPP";
export type PhoneChannel = "SMS" | "WHATSAPP";

export interface SignInSwitches {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
}

export function signInSwitches(setting: {
  signInEmail: boolean;
  signInSms: boolean;
  signInWhatsapp: boolean;
}): SignInSwitches {
  return {
    email: setting.signInEmail,
    sms: setting.signInSms,
    whatsapp: setting.signInWhatsapp,
  };
}

export function isChannelOn(
  switches: SignInSwitches,
  channel: SignInChannel,
): boolean {
  if (channel === "EMAIL") return switches.email;
  if (channel === "SMS") return switches.sms;
  return switches.whatsapp;
}

/**
 * The phone channels to try, in order, for a code asked for on `requested`:
 * the one asked for first (when on), then the other one as the backup (when
 * on). Empty when both are off: the shopper is asked to use their email.
 */
export function phoneChannelsToTry(
  switches: SignInSwitches,
  requested: PhoneChannel,
): PhoneChannel[] {
  const other: PhoneChannel = requested === "WHATSAPP" ? "SMS" : "WHATSAPP";
  return [requested, other].filter((c) => isChannelOn(switches, c));
}

/** True when the switches leave at least one way to sign in. */
export function hasAnySignInChannel(switches: SignInSwitches): boolean {
  return switches.email || switches.sms || switches.whatsapp;
}
