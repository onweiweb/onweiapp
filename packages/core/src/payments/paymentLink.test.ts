import { describe, expect, it, vi } from "vitest";
import { createRazorpayPaymentLink } from "./razorpay";

describe("Razorpay payment link", () => {
  it("asks Razorpay for a link with the amount, reference and notify", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        id: "plink_1",
        short_url: "https://rzp.io/x",
        status: "created",
        amount: 188000,
      }),
    );
    const link = await createRazorpayPaymentLink(
      { keyId: "k", keySecret: "s" } as never,
      {
        amountPaise: 188000,
        referenceId: "ONW1006-Pabc",
        description: "Onwei order #ONW1006",
        customer: { email: "a@example.test", contact: "+919999999999" },
        notify: { sms: true, email: true },
        notes: { onweiOrderId: "o1", purpose: "repay" },
      },
      fetchImpl as never,
    );
    expect(link.short_url).toBe("https://rzp.io/x");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain("/payment_links");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      amount: 188000,
      currency: "INR",
      reference_id: "ONW1006-Pabc",
      notify: { sms: true, email: true },
      notes: { onweiOrderId: "o1" },
    });
  });

  it("refuses an amount under one rupee", async () => {
    await expect(
      createRazorpayPaymentLink(
        { keyId: "k", keySecret: "s" } as never,
        {
          amountPaise: 50,
          referenceId: "x",
          description: "x",
          customer: {},
          notify: { sms: false, email: false },
        },
        vi.fn() as never,
      ),
    ).rejects.toThrow();
  });
});
