import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddressForm } from "./AddressForm";

const STATES = ["Telangana", "Maharashtra"] as const;
let lookup: Record<string, unknown> = {};
const posts: unknown[] = [];

beforeEach(() => {
  posts.length = 0;
  lookup = {
    ok: true,
    known: true,
    deliverable: true,
    cod: true,
    city: "Hyderabad",
    state: "Telangana",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/checkout/pincode"))
        return new Response(JSON.stringify(lookup), { status: 200 });
      posts.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          ok: true,
          address: { id: "a1", ...JSON.parse(String(init?.body)) },
        }),
        { status: 200 },
      );
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const typePin = async (pin: string) => {
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Pincode"), {
      target: { value: pin },
    });
  });
  await act(async () => {});
};

describe("AddressForm", () => {
  it("asks for flat, area, then pincode, and fills editable city and state from it", async () => {
    render(<AddressForm states={STATES} onSaved={vi.fn()} />);
    const labels = screen
      .getAllByText(/^(Pincode|Flat, house no\., building|Full name)$/)
      .map((n) => n.textContent);
    expect(labels).toEqual([
      "Flat, house no., building",
      "Pincode",
      "Full name",
    ]);
    await typePin("500067");
    const city = screen.getByLabelText("City") as HTMLInputElement;
    expect(city.value).toBe("Hyderabad");
    expect((screen.getByLabelText("State") as HTMLSelectElement).value).toBe(
      "Telangana",
    );
    expect(screen.queryByText(/Delivery available/)).toBeNull();
    fireEvent.change(city, { target: { value: "Secunderabad" } });
    expect(city.value).toBe("Secunderabad");
  });

  it("says so at once when we don't deliver to the pincode", async () => {
    lookup = {
      ok: true,
      known: true,
      deliverable: false,
      cod: false,
      city: "Far",
      state: "Telangana",
    };
    render(<AddressForm states={STATES} onSaved={vi.fn()} />);
    await typePin("799001");
    expect(screen.getByRole("alert").textContent).toMatch(
      /don't deliver to this pincode/,
    );
  });

  it("leaves city and state to fill in when the lookup can't tell", async () => {
    lookup = { ok: true, known: false };
    render(<AddressForm states={STATES} onSaved={vi.fn()} />);
    await typePin("500067");
    expect(screen.getByLabelText("City")).toBeTruthy();
    expect(screen.getByLabelText("State")).toBeTruthy();
  });

  it("flags a short mobile number when the field is left", () => {
    render(<AddressForm states={STATES} onSaved={vi.fn()} />);
    const phone = screen.getByLabelText("Mobile number");
    fireEvent.change(phone, { target: { value: "98765" } });
    fireEvent.blur(phone);
    expect(screen.getByText("Enter a 10-digit mobile number.")).toBeTruthy();
  });

  it("saves from outside the form (checkout's pay button) and stops on a missing field", async () => {
    const saveRef: { current: (() => Promise<unknown>) | null } = {
      current: null,
    };
    const onSaved = vi.fn();
    render(
      <AddressForm
        states={STATES}
        onSaved={onSaved}
        hideSubmit
        saveRef={saveRef as never}
        defaultName="Test Shopper"
        defaultPhone="+919876543210"
      />,
    );
    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
    let saved: unknown;
    await act(async () => {
      saved = await saveRef.current!();
    });
    expect(saved).toBeNull();
    expect(posts).toHaveLength(0);
    await typePin("500067");
    fireEvent.change(screen.getByLabelText("Flat, house no., building"), {
      target: { value: "Flat 12, Test Residency" },
    });
    await act(async () => {
      saved = await saveRef.current!();
    });
    expect(posts[0]).toMatchObject({
      postalCode: "500067",
      city: "Hyderabad",
      state: "Telangana",
      line1: "Flat 12, Test Residency",
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(saved).toMatchObject({ id: "a1" });
  });
});
