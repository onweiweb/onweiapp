// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteSettingSummary } from "@onwei/core";

const phoneCodeMode = vi.fn();
const sendSmsSignInCode = vi.fn();
const sendWhatsAppCode = vi.fn();
vi.mock("./phoneCode", () => ({
  phoneCodeMode: (...a: unknown[]) => phoneCodeMode(...a),
  sendSmsSignInCode: (...a: unknown[]) => sendSmsSignInCode(...a),
  sendWhatsAppCode: (...a: unknown[]) => sendWhatsAppCode(...a),
}));

import { deliverPhoneCode, planPhoneCode } from "./phoneCodeDelivery";

function setting(on: { sms?: boolean; whatsapp?: boolean } = {}) {
  return {
    siteMode: "PREORDERS",
    signInEmail: true,
    signInSms: on.sms ?? true,
    signInWhatsapp: on.whatsapp ?? true,
  } as SiteSettingSummary;
}

describe("phone sign-in codes with switches and SMS backup", () => {
  beforeEach(() => {
    phoneCodeMode.mockReset();
    sendSmsSignInCode.mockReset();
    sendWhatsAppCode.mockReset();
    phoneCodeMode.mockImplementation(async (channel: string) => ({
      mode: channel === "SMS" ? "sms" : "whatsapp",
    }));
  });

  it("sends the same code by SMS when WhatsApp fails", async () => {
    const plan = await planPhoneCode("WHATSAPP", setting());
    if (!plan.ok) throw new Error("expected a plan");
    sendWhatsAppCode.mockResolvedValue(false);
    sendSmsSignInCode.mockResolvedValue(true);
    const result = await deliverPhoneCode(plan, "+919000000000", "123456");
    expect(result).toEqual({ ok: true, sentVia: "SMS" });
    expect(sendSmsSignInCode).toHaveBeenCalledWith(
      "+919000000000",
      "123456",
      undefined,
    );
  });

  it("says WhatsApp failed when the SMS backup fails too", async () => {
    const plan = await planPhoneCode("WHATSAPP", setting());
    if (!plan.ok) throw new Error("expected a plan");
    sendWhatsAppCode.mockResolvedValue(false);
    sendSmsSignInCode.mockResolvedValue(false);
    expect(await deliverPhoneCode(plan, "+919000000000", "123456")).toEqual({
      ok: false,
      reason: "WHATSAPP_SEND_FAILED",
    });
  });

  it("goes straight to SMS when WhatsApp is switched off", async () => {
    const plan = await planPhoneCode("WHATSAPP", setting({ whatsapp: false }));
    if (!plan.ok) throw new Error("expected a plan");
    sendSmsSignInCode.mockResolvedValue(true);
    expect(await deliverPhoneCode(plan, "+919000000000", "123456")).toEqual({
      ok: true,
      sentVia: "SMS",
    });
    expect(sendWhatsAppCode).not.toHaveBeenCalled();
  });

  it("refuses with PHONE_OFF when both phone ways are off", async () => {
    expect(
      await planPhoneCode("SMS", setting({ sms: false, whatsapp: false })),
    ).toEqual({ ok: false, reason: "PHONE_OFF" });
  });
});
