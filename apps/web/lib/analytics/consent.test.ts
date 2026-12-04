import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONSENT_EVENT,
  adsAllowed,
  readCookieChoice,
  resetCookieChoice,
  saveCookieChoice,
} from "./consent";
import { newMetaEventId } from "./metaPixel";

describe("cookie choice", () => {
  afterEach(() => resetCookieChoice());

  it("starts with no choice and the pixel on", () => {
    expect(readCookieChoice()).toBeNull();
    expect(adsAllowed()).toBe(true);
    expect(newMetaEventId()).toMatch(/\S{8,}/);
  });

  it("remembers Accept and tells the page", () => {
    const heard = vi.fn();
    window.addEventListener(CONSENT_EVENT, heard);
    saveCookieChoice("granted");
    expect(readCookieChoice()).toBe("granted");
    expect(adsAllowed()).toBe(true);
    expect(newMetaEventId()).toMatch(/\S{8,}/);
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(CONSENT_EVENT, heard);
  });

  it("Decline keeps ads off, and reset asks again", () => {
    saveCookieChoice("denied");
    expect(readCookieChoice()).toBe("denied");
    expect(adsAllowed()).toBe(false);
    expect(newMetaEventId()).toBeUndefined();
    resetCookieChoice();
    expect(readCookieChoice()).toBeNull();
  });
});
