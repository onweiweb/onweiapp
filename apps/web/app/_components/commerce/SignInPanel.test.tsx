import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const applySignIn = vi.fn(async () => {});
vi.mock("./CartProvider", () => ({ useCart: () => ({ applySignIn }) }));
vi.mock("./useSignInOptions", () => ({
  loadSignInOptions: () =>
    Promise.resolve({ email: true, sms: true, whatsapp: true }),
  phoneChannels: () => ["WHATSAPP", "SMS"],
  useSignInOptions: () => ({ email: true, sms: true, whatsapp: true }),
}));
vi.mock("../../../lib/analytics/track", () => ({ track: vi.fn() }));
vi.mock("../../../lib/analytics/metaPixel", () => ({
  metaTrack: vi.fn(),
  newMetaEventId: () => "test-id",
}));

import { SignInPanel } from "./SignInPanel";

const calls: string[] = [];
let codeOk = true;
beforeEach(() => {
  calls.length = 0;
  codeOk = true;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      const body = url.includes("request-otp")
        ? {
            ok: true,
            sentVia: "EMAIL",
            identifier: "a@b.co",
            resendAfterSeconds: 30,
          }
        : codeOk
          ? { ok: true, session: null, cart: null }
          : { ok: false, reason: "INVALID_CODE" };
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SignInPanel", () => {
  it("checks the code as soon as the 6th digit is in, with no extra tap", async () => {
    const onDone = vi.fn();
    render(<SignInPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/email, mobile/i), {
      target: { value: "a@b.co" },
    });
    await act(async () => {
      fireEvent.submit(
        screen.getByLabelText(/email, mobile/i).closest("form")!,
      );
    });
    const codeBox = await screen.findByLabelText(/^enter otp$/i);
    fireEvent.change(codeBox, { target: { value: "12345" } });
    expect(calls.some((u) => u.includes("verify-otp"))).toBe(false);
    await act(async () => {
      fireEvent.change(codeBox, { target: { value: "123456" } });
    });
    expect(calls.filter((u) => u.includes("verify-otp"))).toHaveLength(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("clears a wrong code and shakes the box for a fresh try", async () => {
    codeOk = false;
    const onDone = vi.fn();
    render(<SignInPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/email, mobile/i), {
      target: { value: "a@b.co" },
    });
    await act(async () => {
      fireEvent.submit(
        screen.getByLabelText(/email, mobile/i).closest("form")!,
      );
    });
    const codeBox = (await screen.findByLabelText(
      /^enter otp$/i,
    )) as HTMLInputElement;
    await act(async () => {
      fireEvent.change(codeBox, { target: { value: "000000" } });
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(codeBox.value).toBe("");
    expect(codeBox.parentElement?.className).toContain("ui-shake");
    expect(document.activeElement).toBe(codeBox);
  });
});
