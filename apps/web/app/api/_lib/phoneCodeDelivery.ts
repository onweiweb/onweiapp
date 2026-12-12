import {
  phoneChannelsToTry,
  signInSwitches,
  type PhoneChannel,
  type PhoneOtpMode,
  type SiteSettingSummary,
} from "@onwei/core";
import {
  phoneCodeMode,
  sendSmsSignInCode,
  sendWhatsAppCode,
} from "./phoneCode";

/**
 * Phone sign-in codes with the admin switches (Settings > Sign-in codes) and
 * an automatic SMS backup (owner, 2026-12-12): a code asked for on a
 * switched-off channel goes by the other one, and when WhatsApp doesn't go
 * through (for example Meta's spam limit) the same code is sent by SMS.
 * Shared by sign-in and My Account.
 */
export type PhoneCodePlan =
  | {
      ok: true;
      tries: Array<{ channel: PhoneChannel; mode: PhoneOtpMode }>;
      /** Set when the first try uses the static test code. */
      fixedCode?: string;
    }
  | { ok: false; reason: "PHONE_OFF" | "PHONE_UNAVAILABLE" };

export async function planPhoneCode(
  requested: PhoneChannel,
  setting: SiteSettingSummary,
): Promise<PhoneCodePlan> {
  const channels = phoneChannelsToTry(signInSwitches(setting), requested);
  if (channels.length === 0) return { ok: false, reason: "PHONE_OFF" };
  const tries: Array<{ channel: PhoneChannel; mode: PhoneOtpMode }> = [];
  for (const channel of channels) {
    const mode = await phoneCodeMode(channel, setting.siteMode);
    if (mode.mode === "unavailable") continue;
    // A static test code can't back up a real one (the codes differ).
    if (tries.length > 0 && mode.mode === "static") continue;
    tries.push({ channel, mode });
    if (mode.mode === "static") break;
  }
  if (tries.length === 0) return { ok: false, reason: "PHONE_UNAVAILABLE" };
  const first = tries[0]!.mode;
  return {
    ok: true,
    tries,
    fixedCode: first.mode === "static" ? first.code : undefined,
  };
}

/** Sends the code, falling back to the next channel when one fails. */
export async function deliverPhoneCode(
  plan: Extract<PhoneCodePlan, { ok: true }>,
  phone: string,
  code: string,
  customerId?: string,
): Promise<
  | { ok: true; sentVia: PhoneChannel }
  | { ok: false; reason: "SMS_SEND_FAILED" | "WHATSAPP_SEND_FAILED" }
> {
  for (const { channel, mode } of plan.tries) {
    // Static code (before a provider is set up): nothing is sent.
    if (mode.mode === "static") return { ok: true, sentVia: channel };
    const sent =
      mode.mode === "sms"
        ? await sendSmsSignInCode(phone, code, customerId)
        : await sendWhatsAppCode(phone, code, customerId);
    if (sent) return { ok: true, sentVia: channel };
  }
  return {
    ok: false,
    reason:
      plan.tries[0]!.channel === "SMS"
        ? "SMS_SEND_FAILED"
        : "WHATSAPP_SEND_FAILED",
  };
}
