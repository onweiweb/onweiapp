import { describe, expect, it } from "vitest";
import {
  META_CATALOG_COLUMNS,
  metaCatalogCsv,
  plainDescription,
  type MetaCatalogRow,
} from "./metaCatalog";

const row: MetaCatalogRow = {
  id: "p1",
  title: 'Pro Mat 6mm, "grip"',
  description: "Thick, soft mat",
  availability: "preorder",
  condition: "new",
  price: "2999.00 INR",
  sale_price: "2399.00 INR",
  link: "https://www.onwei.in/product/pro-mat",
  image_link: "https://blob/x.jpg",
  additional_image_link: "https://blob/y.jpg,https://blob/z.jpg",
  brand: "Onwei",
  product_type: "Pilates",
  availability_date: "2026-12-20T00:00+05:30",
};

describe("metaCatalogCsv", () => {
  it("writes Meta's columns and quotes commas and quotes", () => {
    const [header, line] = metaCatalogCsv([row]).split("\n");
    expect(header).toBe(META_CATALOG_COLUMNS.join(","));
    expect(line).toContain('"Pro Mat 6mm, ""grip"""');
    expect(line).toContain('"https://blob/y.jpg,https://blob/z.jpg"');
    expect(line!.startsWith("p1,")).toBe(true);
  });
});

describe("plainDescription", () => {
  it("drops markdown and HTML marks and keeps one line", () => {
    expect(plainDescription("**Soft** mat\n\n- <b>6mm</b> [care](/care)")).toBe(
      "Soft mat - 6mm care",
    );
  });
  it("is empty for nothing", () => {
    expect(plainDescription(null)).toBe("");
  });
});
