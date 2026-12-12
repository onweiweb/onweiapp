import { describe, expect, it } from "vitest";
import {
  formatOrdinalDate,
  formatOrdinalRange,
  ordinal,
  shopperShipDate,
} from "./ordinalDates";

describe("ordinal dates", () => {
  it("adds the right ending", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "31st",
    ]);
  });

  it("formats days in India time", () => {
    // 15 Dec 20:00 UTC is already 16 Dec in India.
    expect(formatOrdinalDate("2026-12-15T20:00:00Z")).toBe("16th Dec");
    expect(
      formatOrdinalDate("2026-12-20T06:00:00Z", {
        month: "long",
        withYear: true,
      }),
    ).toBe("20th December 2026");
  });

  it("formats ranges", () => {
    expect(
      formatOrdinalRange("2026-12-10T06:00:00Z", "2026-12-15T06:00:00Z"),
    ).toBe("10th-15th Dec");
    expect(
      formatOrdinalRange("2026-12-28T06:00:00Z", "2027-01-02T06:00:00Z"),
    ).toBe("28th Dec-2nd Jan");
    expect(
      formatOrdinalRange("2026-12-16T06:00:00Z", "2026-12-16T09:00:00Z"),
    ).toBe("16th Dec");
  });
});

describe("shopperShipDate", () => {
  // 7 Jan 2027, start of the day in India.
  const shipDate = new Date("2027-01-06T18:30:00.000Z");

  it("keeps the campaign's date while it is ahead", () => {
    expect(
      shopperShipDate(shipDate, new Date("2027-01-01T10:00:00.000Z")),
    ).toEqual(shipDate);
  });

  it("gives today plus 2 working days once the date has passed", () => {
    // Thursday 7 Jan, 11pm IST: Friday, Saturday, so 9 Jan.
    expect(
      shopperShipDate(shipDate, new Date("2027-01-07T17:30:00.000Z")),
    ).toEqual(new Date("2027-01-08T18:30:00.000Z"));
  });

  it("skips Sunday", () => {
    // Friday 8 Jan: Saturday, (Sunday), Monday 11 Jan.
    expect(
      shopperShipDate(shipDate, new Date("2027-01-08T04:30:00.000Z")),
    ).toEqual(new Date("2027-01-10T18:30:00.000Z"));
  });

  it("is empty with no ship date", () => {
    expect(shopperShipDate(null)).toBeNull();
  });
});
