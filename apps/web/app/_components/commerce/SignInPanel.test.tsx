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
beforeEach(() => {
  calls.length = 0;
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
        : { ok: true, session: null, cart: null };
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
    const codeBox = await screen.findByLabelText(/^code$/i);
    fireEvent.change(codeBox, { target: { value: "12345" } });
    expect(calls.some((u) => u.includes("verify-otp"))).toBe(false);
    await act(async () => {
      fireEvent.change(codeBox, { target: { value: "123456" } });
    });
    expect(calls.filter((u) => u.includes("verify-otp"))).toHaveLength(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
