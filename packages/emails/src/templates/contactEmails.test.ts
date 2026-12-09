import { describe, expect, it } from "vitest";
import {
  renderContactAlertEmail,
  renderWarrantyClaimAlertEmail,
  renderComplaintAckEmail,
} from "./contactEmails";

describe("renderContactAlertEmail", () => {
  it("names the sender and escapes what they typed", () => {
    const email = renderContactAlertEmail({
      fullName: "Asha",
      email: "asha@example.com",
      phone: null,
      message: "<b>hi</b>",
      adminUrl: "https://admin.onwei.in/messages",
    });
    expect(email.subject).toBe("New message from Asha");
    expect(email.text).toContain("Phone: not given");
    expect(email.html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(email.html).not.toContain("<b>hi</b>");
  });
});

describe("renderWarrantyClaimAlertEmail", () => {
  it("names the product and escapes what they typed", () => {
    const email = renderWarrantyClaimAlertEmail({
      fullName: "<Asha>",
      productName: "OnWei Reset Soft-more",
      orderNumber: "ONW1234",
      mediaCount: 2,
      adminUrl: "https://admin.onwei.in/warranty-claims",
    });
    expect(email.subject).toBe(
      "Warranty claim: OnWei Reset Soft-more, from <Asha>",
    );
    expect(email.text).toContain("Photos or videos: 2");
    expect(email.html).toContain("&lt;Asha&gt;");
  });
});

describe("renderComplaintAckEmail", () => {
  it("promises a reply within 48 hours and resolution within a month", () => {
    const email = renderComplaintAckEmail({
      name: "Asha <Rao>",
      kind: "warranty",
      productName: "OnWei Reset Soft-more",
    });
    expect(email.subject).toBe("We've got your warranty claim");
    expect(email.text).toContain("Hi Asha,");
    expect(email.text).toContain("for OnWei Reset Soft-more");
    expect(email.text).toContain("within 48 hours");
    expect(email.text).toContain("within one month");
    expect(email.html).not.toContain("<Rao>");
  });
});
