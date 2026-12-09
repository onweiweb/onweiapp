import { describe, expect, it } from "vitest";
import { renderNewOrderAlertEmail } from "./orderEmails";

describe("new order alert", () => {
  const email = renderNewOrderAlertEmail({
    name: "Test Buyer",
    orderNumber: "ONW9999",
    paymentMethod: "RAZORPAY",
    items: [
      { name: "Mat", variant: "", quantity: 1, total: 188000 },
      { name: "Gift box", variant: "", quantity: 1, total: 0, free: true },
    ],
    subtotal: 235000,
    discounts: [{ label: "Insider week, 20% off", amount: 47000 }],
    shippingFee: 0,
    codFee: 0,
    total: 188000,
    address: {
      fullName: "Test Buyer",
      line1: "1 Test Road",
      line2: null,
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400001",
    },
    adminUrl: "https://admin.example.test/orders/abc",
    contact: { email: "buyer@example.test", phone: "+919999900000" },
    isPreorder: true,
  });

  it("links straight to the order and shows who ordered", () => {
    expect(email.html).toContain("https://admin.example.test/orders/abc");
    expect(email.html).toContain("View order #ONW9999");
    expect(email.html).toContain("buyer@example.test");
    expect(email.html).toContain("Pre-order");
  });

  it("marks free lines as Free", () => {
    expect(email.text).toContain("Gift box x 1: Free");
  });
});
