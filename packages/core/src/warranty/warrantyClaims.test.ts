import { describe, expect, it } from "vitest";
import { isWarrantyMediaUrl, validateWarrantyInput } from "./warrantyClaims";

const GOOD = {
  fullName: " Asha Rao ",
  email: "ASHA@example.com",
  phone: "98765 43210",
  productId: "prod_1",
  orderNumber: " onw 1234 ",
  issue: "",
  mediaUrls: [
    "https://abc.public.blob.vercel-storage.com/warranty/x/photo.jpg",
  ],
};

describe("warranty claims", () => {
  it("cleans a good claim", () => {
    expect(validateWarrantyInput(GOOD)).toEqual({
      ok: true,
      value: {
        fullName: "Asha Rao",
        email: "asha@example.com",
        phone: "+919876543210",
        productId: "prod_1",
        orderNumber: "ONW1234",
        issue: null,
        mediaUrls: GOOD.mediaUrls,
      },
    });
  });

  it("explains every missing field in plain words", () => {
    const result = validateWarrantyInput({
      fullName: "",
      email: "nope",
      phone: "",
      productId: "",
      orderNumber: "",
      issue: "",
      mediaUrls: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(
      ["email", "fullName", "orderNumber", "phone", "productId"].sort(),
    );
  });

  it("only takes files uploaded for warranty claims", () => {
    expect(isWarrantyMediaUrl(GOOD.mediaUrls[0]!)).toBe(true);
    expect(
      isWarrantyMediaUrl(
        "https://abc.public.blob.vercel-storage.com/products/a.jpg",
      ),
    ).toBe(false);
    expect(isWarrantyMediaUrl("https://evil.example.com/warranty/a.jpg")).toBe(
      false,
    );
    expect(
      validateWarrantyInput({
        ...GOOD,
        mediaUrls: ["https://evil.example.com/a"],
      }).ok,
    ).toBe(false);
  });
});
