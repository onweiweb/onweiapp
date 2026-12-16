import { describe, expect, it } from "vitest";
import {
  renderNewOrderAlertEmail,
  renderOrderConfirmationEmail,
} from "./orderEmails";
import { renderPreorderConfirmedEmail } from "./preorderEmails";

const order = {
  name: "Test Buyer",
  orderNumber: "ONW2001",
  paymentMethod: "COD" as const,
  items: [{ name: "Mat", variant: "", quantity: 1, total: 130000 }],
  subtotal: 130000,
  discounts: [],
  shippingFee: 0,
  codFee: 0,
  total: 130000,
  codAdvance: 19900,
  address: null,
};

describe("part payment emails", () => {
  it("shows the advance paid and the cash left for the door", () => {
    const email = renderOrderConfirmationEmail(order);
    expect(email.text).toContain("Total: ₹1,300");
    expect(email.text).toContain("Paid online: ₹199");
    expect(email.text).toContain("To pay on delivery: ₹1,101");
    expect(email.html).toContain("Paid online");
  });

  it("keeps full cash on delivery as one line", () => {
    const email = renderOrderConfirmationEmail({ ...order, codAdvance: 0 });
    expect(email.text).toContain("To pay on delivery: ₹1,300");
    expect(email.text).not.toContain("Paid online");
  });

  it("calls it a part payment in the staff alert", () => {
    const email = renderNewOrderAlertEmail({
      ...order,
      adminUrl: "https://admin.example.test/orders/abc",
      contact: { email: null, phone: null },
    });
    expect(email.subject).toContain("part payment");
  });

  it("tells a pre-order customer what to pay at the door", () => {
    const email = renderPreorderConfirmedEmail({
      name: "Test Buyer",
      orderNumber: "ONW2001",
      items: [{ label: "Mat", quantity: 1, total: 130000 }],
      tierLabel: "Lap 2",
      gifts: [],
      total: 130000,
      payOnDelivery: 110100,
      expectedShipDate: null,
    });
    expect(email.text).toContain("Pay ₹1,101 in cash or UPI when it arrives");
    expect(email.text).not.toContain("paid in full");
  });
});
