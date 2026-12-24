import { formatOrdinalDate } from "@onwei/core/dates";
/**
 * Every customer-facing line for cart, sign-in, checkout, account and
 * returns (docs/COMMERCE_BUILD_PLAN.md section 11). The server answers with a
 * reason code; the UI shows the line from here. Change copy here only.
 */

export function rupees(paise: number): string {
  const hidePaise = paise % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hidePaise ? 0 : 2,
    maximumFractionDigits: hidePaise ? 0 : 2,
  }).format(paise / 100);
}

/**
 * An item's price in the cart and checkout, to the rupee. An order-wide
 * discount split across items leaves paise on each share (₹6,379.34, owner
 * screenshot 2026-12-24); the totals stay exact.
 */
export function lineRupees(paise: number): string {
  return rupees(Math.round(paise / 100) * 100);
}

export const CART_ERRORS: Record<string, string> = {
  NOT_AVAILABLE: "This item isn't available right now.",
  OUT_OF_STOCK: "That's sold out for now.",
  PREORDER_ONLY: "Not available for pre-order. Coming at launch.",
  INVALID_QUANTITY: "Pick a quantity from 1 to 10.",
  INSIDERS_ONLY:
    "Pre-orders are for Insiders only. Apply, or log in if you're one.",
  NETWORK: "Couldn't update your cart. Try again.",
};

/** Why a code didn't apply, in plain words. */
export function codeMessage(input: {
  problem: string | null;
  short?: number;
  blockedBy?: string;
}): string {
  switch (input.problem) {
    case "NOT_VALID":
      return "This code isn't valid right now. Check the spelling or try another.";
    case "SIGN_IN_REQUIRED":
      return "Sign in to use this code.";
    case "FIRST_ORDER_ONLY":
      return "This code is for your first order only.";
    case "INSIDERS_ONLY":
      return "This code is for Onwei Insiders.";
    case "ALREADY_USED":
      return "You've already used this code.";
    case "INSIDER_CODE_NOT_YOURS":
      return "Insider codes only work when you're signed in with the email or phone you joined with.";
    case "INSIDER_SIGN_IN":
      return "Sign in with the email or phone you joined with to use your Insider code.";
    case "MIN_ORDER":
      return `Add ${rupees(input.short ?? 0)} more to use this code.`;
    case "MIN_ITEMS":
      return `Add ${input.short ?? 1} more item${input.short === 1 ? "" : "s"} to use this code.`;
    case "NO_ELIGIBLE_ITEMS":
      return "Nothing in your bag qualifies for this code.";
    case "PREPAID_ONLY":
      return "This code works with online payment only.";
    case "NOT_WITH_INSIDER":
      return "This code can't be used with your Insider discount. We've kept the one that saves you more.";
    case "NOT_WITH_COUPON":
      return input.blockedBy
        ? `This code can't be used with ${input.blockedBy}. We've kept the one that saves you more.`
        : "This code can't be combined with another offer.";
    case "NOT_FOR_PREORDERS":
      return "This code works on normal orders, not pre-orders.";
    case "PREORDERS_ONLY":
      return "This code only works on pre-orders.";
    case "BETTER_OFFER":
      return "Another offer in your bag saves you more, so we used that one.";
    case "RATE_LIMITED":
      return "That's a lot of tries. Wait a few minutes and try again.";
    default:
      return "We couldn't apply that code. Try again.";
  }
}

export const SIGN_IN_ERRORS: Record<string, string> = {
  TIMEOUT: "Request timed out. Try again.",
  UNKNOWN_INSIDER:
    "Insider ID not found. Check it, or use email or mobile number.",
  INVALID_EMAIL: "That email doesn't look right. Check it and try again.",
  INVALID_PHONE: "Enter a 10-digit mobile number.",
  PHONE_UNAVAILABLE:
    "Signing in by phone isn't available yet. Use your email instead.",
  PHONE_OFF: "Mobile OTP is unavailable. Use email.",
  EMAIL_OFF: "Email OTP is unavailable. Use mobile number.",
  RATE_LIMITED: "Too many attempts. Try again in a few minutes.",
  SEND_FAILED: "We couldn't send the code. Try again in a moment.",
  SMS_SEND_FAILED: "Couldn't send SMS. Try WhatsApp or email.",
  WHATSAPP_SEND_FAILED: "Couldn't send OTP. Try email.",
  CONSENT_REQUIRED: "Please refresh the page and try again.",
  INCORRECT_CODE: "Incorrect OTP. Try again.",
  EXPIRED: "OTP expired. Resend OTP.",
  NOT_FOUND: "Ask for a new code and try again.",
  MAX_ATTEMPTS_EXCEEDED: "Too many incorrect attempts. Resend OTP.",
  TAKEN: "This is already linked to another Onwei account.",
  NETWORK: "Something went wrong. Try again.",
};

export const CHECKOUT_ERRORS: Record<string, string> = {
  NOT_SIGNED_IN: "Sign in to place your order.",
  PREORDER_ONLY: "Pre-orders are closed. They reopen with the next lap.",
  EMPTY_CART: "Your bag is empty.",
  CART_NEEDS_ATTENTION: "Review the marked items before you pay.",
  ADDRESS_REQUIRED: "Add the address we should deliver to.",
  EMAIL_REQUIRED: "Add your email so we can send your order details.",
  PIN_NOT_SERVICEABLE:
    "We don't deliver to this pincode yet. Try another address.",
  COD_NOT_AVAILABLE:
    "Cash on delivery isn't available for this order. Pay online instead.",
  COD_NOT_AVAILABLE_HERE:
    "Cash on Delivery isn't available for this pincode. Pay online.",
  PRICE_CHANGED: "Your total has changed. Review it, then pay.",
  OUT_OF_STOCK: "An item just went out of stock. Your cart is updated.",
  COUPON_USED_UP: "A code in your bag just ran out. We've updated your total.",
  PAYMENT_UNAVAILABLE:
    "Online payment is unavailable. Try again, or choose Cash on Delivery.",
  SIGNATURE_MISMATCH:
    "We couldn't confirm that payment. If money left your account, it'll be refunded automatically.",
  EXPIRED: "Payment session expired. Try again from your cart.",
  NETWORK: "Something went wrong. Try again.",
};

export const ADDRESS_FIELD_ERRORS: Record<string, string> = {
  fullName: "Enter full name.",
  phone: "Enter a 10-digit mobile number.",
  line1: "Enter flat, house no. and building.",
  city: "Enter city.",
  state: "Select state.",
  postalCode: "Enter a 6-digit pincode.",
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Waiting for payment",
  RESERVED: "Reserved",
  CONFIRMED: "Confirmed",
  PACKED: "Packing",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return requested",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
};

export const RETURN_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "We're reviewing it",
  APPROVED: "Approved, pickup coming",
  REJECTED: "Not accepted",
  PICKED_UP: "Picked up",
  RECEIVED: "Received by us",
  REFUNDED: "Refunded",
  EXCHANGED: "Exchange sent",
};

export const RETURN_ERRORS: Record<string, string> = {
  NOTHING_SELECTED: "Pick at least one item to return.",
  TOO_MANY: "You can't return more than you ordered.",
  NOT_RETURNABLE: "One of these items can't be returned.",
  INVALID_REASON: "Pick a reason.",
  RESOLUTION_NOT_OFFERED: "That option isn't offered right now.",
  UPI_REQUIRED:
    "Add your UPI ID (like name@okaxis) so we can send your refund.",
  NOT_FOUND: "We couldn't find that order.",
  NETWORK: "Something went wrong. Check your connection and try again.",
};

export const RETURN_BLOCKED_LABELS: Record<string, string> = {
  NOT_DELIVERED: "Returns open once it's delivered",
  WINDOW_CLOSED: "Return window has closed",
  NOT_RETURNABLE: "This item can't be returned",
  ALREADY_REQUESTED: "Return already requested",
};

/**
 * Plain words for Razorpay's failure reason codes (`error.reason`), shown on
 * the payment failed page. Matched loosely, since Razorpay adds codes over
 * time; anything unknown falls back to the general list of causes.
 */
const PAYMENT_FAILURE_PATTERNS: [RegExp, string][] = [
  [/insufficient|balance/, "Your bank said there wasn't enough balance."],
  [/otp|authentication|3ds|auth_/, "The OTP or bank check didn't go through."],
  [/timed?_?out|timeout|expired/, "The payment request timed out."],
  [/limit/, "You've hit the limit on your card or UPI app."],
  [/declined|rejected|blocked|risk/, "Your bank declined the payment."],
  [/invalid|incorrect|mismatch/, "The card or UPI details didn't match."],
  [/cancel/, "The payment was cancelled before it finished."],
  [
    /bank|server|technical|gateway|network/,
    "Your bank had a technical problem. Trying again usually works.",
  ],
];

export function paymentFailureMessage(code: string | undefined): string | null {
  if (!code || code === "payment_failed") return null;
  for (const [pattern, message] of PAYMENT_FAILURE_PATTERNS) {
    if (pattern.test(code)) return message;
  }
  return null;
}

/**
 * The delivery line at checkout and on orders. Pre-orders say when
 * deliveries start (owner, 2026-12-10); other orders the usual time.
 */
export function deliveryLine(
  preorder: {
    shipsFrom: string | Date | null;
  } | null,
): string {
  if (!preorder) return "Standard delivery, usually 3 to 5 working days.";
  return preorder.shipsFrom
    ? `Deliveries begin after ${formatOrdinalDate(preorder.shipsFrom, {
        month: "long",
        withYear: true,
      })}, and we'll keep you posted at every step.`
    : "Pre-order: it ships as soon as it's ready, and we'll keep you posted at every step.";
}

/**
 * One line at the top of checkout for a pre-order bag (owner, 2026-12-24),
 * from the campaign's ship date. Nothing when no date is set.
 */
export function preorderShipLine(
  preorder: { shipsFrom: string | Date | null } | null,
): string | null {
  if (!preorder?.shipsFrom) return null;
  return `Pre-orders start shipping after ${formatOrdinalDate(
    preorder.shipsFrom,
    { month: "long" },
  )}.`;
}

/**
 * Under "try again" after a payment didn't finish (owner, 2026-12-11: a
 * shopper retried UPI nine times without it going through).
 */
export const PAYMENT_OTHER_WAY_TIP =
  "UPI not going through? On the payment screen, pick a card or net banking instead.";
