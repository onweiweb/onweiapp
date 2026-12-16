import { describe, expect, it } from "vitest";
import { buildOrderParcel, partCodAdvanceRefundNote } from "./orderShipments";

const box = {
  parcelLengthCm: 30,
  parcelWidthCm: 25,
  parcelHeightCm: 5,
  defaultItemWeightKg: 0.3,
};

const order = {
  orderNumber: "ONW2001",
  placedAt: new Date("2026-12-16T10:00:00Z"),
  paymentMethod: "COD" as const,
  total: 1300,
  shippingTotal: 0,
  codFee: 0,
  contactEmail: "a@example.com",
  contactPhone: "+919800000000",
  shippingAddressSnapshot: {
    fullName: "Test Buyer",
    phone: "9800000000",
    line1: "1 Road",
    line2: null,
    city: "Hyderabad",
    state: "Telangana",
    postalCode: "500001",
    country: "IN",
  },
  items: [
    {
      productName: "Mat",
      variantLabel: "",
      sku: "MAT-1",
      quantity: 1,
      unitPrice: 1300,
      gstRate: null,
      hsnCode: null,
      weightGrams: 1000,
      box: null,
    },
  ],
};

describe("part payment parcel (iThink)", () => {
  it("asks the courier to collect only what's left after the advance", () => {
    const parcel = buildOrderParcel(order, 199, "ONW2001", box)!;
    expect(parcel.paymentMode).toBe("COD");
    expect(parcel.codAmount).toBe(1101);
    expect(parcel.advanceAmount).toBe(199);
    expect(parcel.totalAmount).toBe(1300);
  });

  it("is full cash on delivery when nothing was paid online", () => {
    const parcel = buildOrderParcel(order, 0, "ONW2001", box)!;
    expect(parcel.codAmount).toBe(1300);
    expect(parcel.advanceAmount).toBe(0);
  });

  it("tells staff to refund the advance when a parcel comes back", () => {
    expect(partCodAdvanceRefundNote(19900)).toContain("₹199 advance");
  });
});
