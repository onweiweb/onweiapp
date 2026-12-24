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
const placeAndPay = vi.fn<
  (input: { method: string; addressId: string }) => Promise<{ ok: boolean }>
>(async () => ({ ok: true }));
vi.mock("./placeAndPay", () => ({
  placeAndPay: (input: { method: string; addressId: string }) =>
    placeAndPay(input),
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

const address = {
  id: "addr1",
  fullName: "Test",
  phone: "9999999999",
  line1: "1 Road",
  line2: null,
  city: "Pune",
  state: "MH",
  postalCode: "411001",
};

function serve(after: { saved: boolean; cart: CartView }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = url.startsWith("/api/checkout/quick")
        ? after.saved
          ? { ok: true, address, email: "a@b.co", name: "Test", phone: null }
          : { ok: true, address: null, email: null, name: null, phone: null }
        : { ok: true, cart: after.cart };
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
}

async function tapThenSignIn(button: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: button }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "code ok" }));
  });
  await act(async () => {});
}

beforeEach(() => {
  push.mockClear();
  placeAndPay.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BagPay, signed out", () => {
  it("asks for the code in the bag, then opens the payment for the way tapped", async () => {
    serve({ saved: true, cart: bag(400000) });
    render(
      <BagPay cart={bag(400000)} onLeave={vi.fn()} details={() => null} />,
    );
    await tapThenSignIn(/cash on delivery/i);
    expect(push).not.toHaveBeenCalled();
    expect(placeAndPay).toHaveBeenCalledTimes(1);
    expect(placeAndPay.mock.calls[0]![0]).toMatchObject({
      method: "COD",
      addressId: "addr1",
    });
  });

  it("goes to checkout with that way picked when there's no saved address", async () => {
    serve({ saved: false, cart: bag(400000) });
    render(
      <BagPay cart={bag(400000)} onLeave={vi.fn()} details={() => null} />,
    );
    await tapThenSignIn(/now, rest on delivery/i);
    expect(placeAndPay).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/checkout?pay=part");
  });

  it("stops for a look when signing in changed the bag", async () => {
    serve({ saved: true, cart: bag(360000) });
    render(
      <BagPay cart={bag(400000)} onLeave={vi.fn()} details={() => null} />,
    );
    await tapThenSignIn(/^pay ₹4,000$/i);
    expect(placeAndPay).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    // Not an Insider (saved items, say): no pill (owner, 2026-12-24).
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("cheers an Insider whose perks came with signing in", async () => {
    serve({
      saved: true,
      cart: {
        ...bag(360000),
        insider: { applied: true },
      } as unknown as CartView,
    });
    render(
      <BagPay cart={bag(400000)} onLeave={vi.fn()} details={() => null} />,
    );
    await tapThenSignIn(/^pay ₹4,000$/i);
    expect(placeAndPay).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(
      /Yay! Your Insider perks are added/,
    );
  });
});
