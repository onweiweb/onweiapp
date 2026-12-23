import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("../../lib/analytics/track", () => ({ track: vi.fn() }));

import { CookieBanner } from "./CookieBanner";

const bar = () => screen.queryByRole("region", { name: "Cookie choice" });
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

beforeEach(() => {
  pathname = "/";
  document.cookie = "onwei_cookie_choice=; Max-Age=0; Path=/";
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("CookieBanner", () => {
  it("shows until a choice is made", () => {
    render(<CookieBanner />);
    expect(bar()).not.toBeNull();
    act(() => fireEvent.click(screen.getByRole("button", { name: "Accept" })));
    expect(bar()).toBeNull();
    expect(document.cookie).toContain("onwei_cookie_choice=granted");
  });

  it("stays out of the way on checkout", () => {
    pathname = "/checkout";
    render(<CookieBanner />);
    expect(bar()).toBeNull();
  });

  it("hides while the bag or a pop-up is open and comes back after", async () => {
    render(<CookieBanner />);
    const popup = document.createElement("div");
    popup.setAttribute("aria-modal", "true");
    await act(async () => {
      document.body.appendChild(popup);
      await frame();
    });
    expect(bar()).toBeNull();
    await act(async () => {
      popup.remove();
      await frame();
    });
    expect(bar()).not.toBeNull();
  });
});
