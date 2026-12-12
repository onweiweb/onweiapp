import { describe, expect, it } from "vitest";
import {
  hasAnySignInChannel,
  isChannelOn,
  phoneChannelsToTry,
} from "./signInChannels";

const ALL = { email: true, sms: true, whatsapp: true };

describe("phoneChannelsToTry", () => {
  it("tries the asked-for channel first, then the other as backup", () => {
    expect(phoneChannelsToTry(ALL, "WHATSAPP")).toEqual(["WHATSAPP", "SMS"]);
    expect(phoneChannelsToTry(ALL, "SMS")).toEqual(["SMS", "WHATSAPP"]);
  });

  it("skips a switched-off channel and moves to the other", () => {
    const noWhatsApp = { ...ALL, whatsapp: false };
    expect(phoneChannelsToTry(noWhatsApp, "WHATSAPP")).toEqual(["SMS"]);
    expect(phoneChannelsToTry(noWhatsApp, "SMS")).toEqual(["SMS"]);
  });

  it("is empty when both phone channels are off", () => {
    expect(
      phoneChannelsToTry({ email: true, sms: false, whatsapp: false }, "SMS"),
    ).toEqual([]);
  });
});

describe("isChannelOn and hasAnySignInChannel", () => {
  it("reads each switch", () => {
    const s = { email: false, sms: true, whatsapp: false };
    expect(isChannelOn(s, "EMAIL")).toBe(false);
    expect(isChannelOn(s, "SMS")).toBe(true);
    expect(isChannelOn(s, "WHATSAPP")).toBe(false);
    expect(hasAnySignInChannel(s)).toBe(true);
    expect(
      hasAnySignInChannel({ email: false, sms: false, whatsapp: false }),
    ).toBe(false);
  });
});
