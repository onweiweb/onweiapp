import { describe, expect, it } from "vitest";
import { renderOrderCancelledEmail } from "./orderEmails";

describe("order cancelled email", () => {
  it("says the refund is on its way when paid online", () => {
    const email = renderOrderCancelledEmail({
      name: "Asha Rao",
      orderNumber: "ONW9999",
      byCustomer: true,
      refundAmount: 188000,
      refunded: true,
      paidOnline: true,
    });
    expect(email.subject).toContain("ONW9999");
    expect(email.text).toContain("As you asked");
    expect(email.text).toContain("₹1,880");
  });

  it("says nothing was charged for cash on delivery", () => {
    const email = renderOrderCancelledEmail({
      name: null,
      orderNumber: "ONW9998",
      byCustomer: false,
      refundAmount: 0,
      refunded: false,
      paidOnline: false,
    });
    expect(email.text).toContain("nothing to refund");
    expect(email.text).toContain("had to cancel");
  });
});
