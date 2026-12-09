import { afterEach, describe, expect, it, vi } from "vitest";
import { insiderMessageValues } from "./memberValues";
import {
  WHATSAPP_PURPOSE_LIST,
  buildTemplateParams,
  isAllowedVariable,
  sampleValuesFor,
} from "./purposes";
import { checkWhatsAppTemplate } from "./templates";
import {
  WHATSAPP_VALUES,
  fixedTextEntry,
  labelOfEntry,
  shortIndianDate,
  whatsAppValue,
} from "./values";

const base = {
  gupshupTemplateId: "",
  templateName: "",
  language: "en",
  headerType: "NONE" as const,
  headerImageUrl: null,
  previewText: "",
  isActive: false,
};

describe("the one list of WhatsApp values", () => {
  it("has a label, sample and unique key for every value", () => {
    const keys = WHATSAPP_VALUES.map((v) => v.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const value of WHATSAPP_VALUES) {
      expect(value.label).not.toBe("");
      expect(value.sample).not.toBe("");
    }
  });

  it("only lists values each message has a sample for", () => {
    for (const info of WHATSAPP_PURPOSE_LIST) {
      for (const key of info.available) expect(whatsAppValue(key)).toBeTruthy();
      const samples = sampleValuesFor(info.purpose);
      expect(Object.keys(samples).sort()).toEqual([...info.available].sort());
    }
  });

  it("lets the welcome use the code, links and dates, not order values", () => {
    for (const key of [
      "firstName",
      "insiderCode",
      "addressLink",
      "addressToken",
      "insidersLink",
      "preorderDate",
      "publicLaunchDate",
    ]) {
      expect(isAllowedVariable("WAITLIST_JOINED", key)).toBe(true);
    }
    expect(isAllowedVariable("WAITLIST_JOINED", "orderNumber")).toBe(false);
    expect(isAllowedVariable("SIGN_IN_CODE", "firstName")).toBe(false);
  });

  it("formats dates the Indian way", () => {
    expect(shortIndianDate(new Date("2026-12-09T20:00:00Z"))).toBe("10 Dec");
  });
});

describe("same text for everyone", () => {
  it("fills the typed text, cleaned", () => {
    expect(
      buildTemplateParams(["firstName", fixedTextEntry("  see you\nsoon ")], {
        firstName: "Priya",
      }),
    ).toEqual(["Priya", "see you soon"]);
    expect(labelOfEntry(fixedTextEntry("hello"))).toBe("hello");
  });

  it("is refused for sign-in codes and when left empty", () => {
    expect(isAllowedVariable("SIGN_IN_CODE", fixedTextEntry("hi"))).toBe(false);
    expect(
      checkWhatsAppTemplate({
        ...base,
        purpose: "WAITLIST_JOINED",
        variables: ["firstName", fixedTextEntry("  ")],
      }),
    ).toBe("Type the text for every blank set to “Same text for everyone”.");
  });

  it("names a value that doesn't fit the message", () => {
    expect(
      checkWhatsAppTemplate({
        ...base,
        purpose: "WAITLIST_JOINED",
        variables: ["code"],
      }),
    ).toBe("“The 6-digit sign-in code” can't be filled in for this message.");
  });
});

describe("insiderMessageValues", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fills the member's name, code and address links", () => {
    vi.stubEnv("INSIDER_LINK_SECRET", "a-long-enough-test-secret-value-123");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.onwei.in/");
    const values = insiderMessageValues({
      id: "entry1",
      fullName: "Priya Sharma",
      email: "p@example.com",
      insiderCode: "WEI4821",
    });
    expect(values).toMatchObject({
      firstName: "Priya",
      fullName: "Priya Sharma",
      email: "p@example.com",
      insiderCode: "WEI4821",
    });
    expect(values.addressToken).toMatch(/^entry1\./);
    expect(values.addressLink).toMatch(
      /^https:\/\/www\.onwei\.in\/insider\/address\?t=entry1/,
    );
  });

  it("leaves the links out without the secret", () => {
    vi.stubEnv("INSIDER_LINK_SECRET", "");
    const values = insiderMessageValues({
      id: "entry1",
      fullName: "Priya",
      email: null,
      insiderCode: null,
    });
    expect(values.addressLink).toBeUndefined();
    expect(
      buildTemplateParams(["firstName", "addressLink"], values),
    ).toBeNull();
  });
});
