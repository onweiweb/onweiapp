// What Meta hears about a bag or a product, shared by the browser pixel and
// our server's copy (Conversions API) so both carry the same numbers. Pure
// and safe to import in the browser (`@onwei/core/meta-shop`). Prices come in
// paise, Meta wants rupees.

/** The few cart line fields Meta needs (a CartLineView fits). */
export interface MetaCartLine {
  variantId: string;
  productId: string;
  productName: string;
  quantity: number;
  /** Paise, after discounts, for the whole line. */
  total: number;
}

export interface MetaCustomData {
  currency: "INR";
  value: number;
  content_type: "product";
  content_ids: string[];
  contents: { id: string; quantity: number; item_price: number }[];
  num_items?: number;
  content_name?: string;
  [key: string]: unknown;
}

const rupees = (paise: number) => Math.round(paise) / 100;

/** One item's price after discounts, in paise. */
function eachPrice(line: MetaCartLine): number {
  return line.quantity > 0 ? line.total / line.quantity : 0;
}

/**
 * Add to cart: the line just added, at the price it went in at, times how
 * many were added (not the whole line when it was already in the bag).
 * Null when the line isn't in the bag (added nothing).
 */
export function metaAddToCartData(
  lines: MetaCartLine[],
  variantId: string,
  added: number,
): MetaCustomData | null {
  const line = lines.find((l) => l.variantId === variantId);
  if (!line || added < 1) return null;
  const price = eachPrice(line);
  return {
    currency: "INR",
    value: rupees(price * added),
    content_type: "product",
    content_ids: [line.productId],
    content_name: line.productName,
    contents: [
      { id: line.productId, quantity: added, item_price: rupees(price) },
    ],
    num_items: added,
  };
}

/** Start checkout and add payment: the whole bag and what it comes to. */
export function metaCartData(
  lines: MetaCartLine[],
  /** Paise: the bag's total as the shopper sees it. */
  total: number,
): MetaCustomData {
  const byProduct = new Map<string, { quantity: number; total: number }>();
  for (const line of lines) {
    if (line.quantity < 1) continue;
    const seen = byProduct.get(line.productId) ?? { quantity: 0, total: 0 };
    seen.quantity += line.quantity;
    seen.total += line.total;
    byProduct.set(line.productId, seen);
  }
  const contents = [...byProduct].map(([id, item]) => ({
    id,
    quantity: item.quantity,
    item_price: rupees(item.total / item.quantity),
  }));
  return {
    currency: "INR",
    value: rupees(total),
    content_type: "product",
    content_ids: contents.map((c) => c.id),
    contents,
    num_items: contents.reduce((n, c) => n + c.quantity, 0),
  };
}

/** A product page view at the price the shop shows (paise). */
export function metaProductData(product: {
  id: string;
  name: string;
  /** Paise, the price a shopper sees on the page. */
  price: number;
}): MetaCustomData {
  return {
    currency: "INR",
    value: rupees(product.price),
    content_type: "product",
    content_ids: [product.id],
    content_name: product.name,
    contents: [
      { id: product.id, quantity: 1, item_price: rupees(product.price) },
    ],
  };
}

/** Event ids we accept from the browser: letters, digits, dashes. */
export const META_EVENT_ID = /^[A-Za-z0-9_-]{8,80}$/;
