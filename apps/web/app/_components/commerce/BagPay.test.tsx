import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { CartView } from "@onwei/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("./CartProvider", () => ({
  useCart: () => ({
    session: { signedIn: false },
    updating: false,
    refresh: vi.fn(),
  }),
}));
vi.mock("../../../lib/analytics/track", () => ({ track: vi.fn() }));
vi.mock("../../../lib/analytics/metaPixel", () => ({
  metaTrackWithServer: vi.fn(),
}));
// The real code box is tested in SignInPanel.test; here a button stands in
// for "the code was right".
vi.mock("./SignInPanel", () => ({
  SignInPanel: ({ onDone }: { onDone: () => Promise<void> }) => (
    <button type="button" onClick={() => void onDone()}>
      code ok
    </button>
  ),
}));

import { BagPay } from "./BagPay";

const bag = (total: number, itemCount = 1) =>
  ({
    lines: [],
    itemCount,
    canCheckout: true,
    pricing: { total, codFee: 0 },
    cash: { cod: null, partCod: null },
    cashTerms: { codFee: 0, partCodFee: 0, partCodAdvance: 50000 },
  }) as unknown as CartView;

function serve(after: CartView) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true, cart: after }), {
          status: 200,
        }),
    ),
  );
}

async function checkoutThenSignIn() {
  fireEvent.click(screen.getByRole("button", { name: /^checkout$/i }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "code ok" }));
  });
  await act(async () => {});
}

beforeEach(() => {
  push.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BagPay, one Checkout button (owner, 2026-12-24)", () => {
  it("has no pay buttons, and says part payment is on", () => {
    const partOnly = {
      ...bag(400000),
      cash: { cod: "OFF", partCod: null },
    } as unknown as CartView;
    render(<BagPay cart={partOnly} onLeave={vi.fn()} details={() => null} />);
    expect(screen.queryByRole("button", { name: /pay/i })).toBeNull();
    expect(
      screen.getByText("Partial COD: ₹500 now, rest on delivery"),
    ).toBeTruthy();
  });

  it("says cash on delivery when it's on, and nothing when no cash way is", () => {
    const codOn = {
      ...bag(400000),
      cash: { cod: null, partCod: "OFF" },
    } as unknown as CartView;
    render(<BagPay cart={codOn} onLeave={vi.fn()} details={() => null} />);
    expect(screen.getByText("Cash on delivery available")).toBeTruthy();
    cleanup();
    const noCash = {
      ...bag(400000),
      cash: { cod: "OFF", partCod: "OFF" },
    } as unknown as CartView;
    render(<BagPay cart={noCash} onLeave={vi.fn()} details={() => null} />);
    expect(screen.queryByText(/delivery/i)).toBeNull();
  });

  it("asks for the OTP in the bag, then opens checkout", async () => {
    serve(bag(400000));
    const onLeave = vi.fn();
    render(
      <BagPay cart={bag(400000)} onLeave={onLeave} details={() => null} />,
    );
    await checkoutThenSignIn();
    expect(onLeave).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/checkout");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("stays to cheer an Insider whose perks came with signing in", async () => {
    serve({
      ...bag(360000),
      insider: { applied: true },
    } as unknown as CartView);
    render(
      <BagPay cart={bag(400000)} onLeave={vi.fn()} details={() => null} />,
    );
    await checkoutThenSignIn();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(
      /Yay! Your Insider perks are added/,
    );
    expect(screen.getByRole("button", { name: /^checkout$/i })).toBeTruthy();
  });
});
