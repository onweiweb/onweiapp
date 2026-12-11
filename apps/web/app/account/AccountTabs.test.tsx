import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AccountTabs } from "./AccountTabs";

const panels = {
  orders: <p>Orders list</p>,
  profile: <p>Profile form</p>,
  addresses: <p>Address book</p>,
};

describe("AccountTabs", () => {
  it("opens on the tab from the link", () => {
    render(<AccountTabs initial="addresses" panels={panels} />);
    expect(screen.getByText("Address book")).toBeVisible();
    expect(screen.getByText("Orders list")).not.toBeVisible();
    expect(screen.getByRole("tab", { name: "Addresses" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("switches tabs on the spot and updates the link", () => {
    window.history.replaceState(null, "", "/account");
    render(<AccountTabs initial="orders" panels={panels} />);
    fireEvent.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.getByText("Profile form")).toBeVisible();
    expect(screen.getByText("Orders list")).not.toBeVisible();
    expect(window.location.search).toBe("?tab=profile");
  });
});
