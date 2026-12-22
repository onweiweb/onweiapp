// Every analytics event the storefront can send, and exactly which details
// each one carries. Add a new event here first, so a typo fails typecheck.
// Never put anything a visitor typed (name, email, phone) in an event.
export interface AnalyticsEvents {
  scroll_depth: { depth: 25 | 50 | 75 | 100 };
  first_interaction: { ms: number; kind: "tap" | "key" | "scroll" };

  form_started: { form_name: string };
  field_focused: { form_name: string; field: string; field_index: number };
  field_completed: { form_name: string; field: string; field_index: number };
  field_error: {
    form_name: string;
    field: string;
    field_index: number;
    error: string;
  };
  submit_attempt: { form_name: string };
  submit_success: { form_name: string };
  submit_failed: { form_name: string; error: string };
  form_abandoned: { form_name: string; last_field: string };

  /** The visitor tapped Okay or Decline on the cookie bar. */
  cookie_choice: { choice: "accepted" | "declined" };

  // Speed (lib/analytics/speed.ts). Only slow cases are sent, except
  // page_ready, sent once per page load.
  /**
   * How long after the link was opened this page started answering taps
   * (before then a tap reloads the whole page). Once per full page load.
   */
  page_ready: { ms: number; page_path: string; connection: string };
  /** A tap on a link took over 3s to show the next page, or never did. */
  slow_navigation: {
    from_path: string;
    to_path: string;
    ms: number;
    gave_up: boolean;
    connection: string;
    /** Tap to the page's data arriving; null when not (yet) arrived. */
    data_ms: number | null;
    /** The page's data came from the prefetch cache (no request). */
    prefetched: boolean;
    /** Processor blocked by long tasks during the wait (Chrome only). */
    busy_ms: number;
  };
  /**
   * A sign-in finished (owner, 2026-12-18: sign-in felt long): the code check
   * and the whole wait until the page was ready, ms. one_trip: the account
   * and bag came with the sign-in reply. Never what was typed.
   */
  sign_in_finished: {
    channel: string;
    verify_ms: number;
    total_ms: number;
    one_trip: boolean;
  };
  /** A bag or sign-in call took over 3s, or failed. */
  slow_request: {
    path: string;
    ms: number;
    failed: boolean;
    signed_in: boolean;
    connection: string;
  };
  /** Page speed numbers (Core Web Vitals), only when rated poor. */
  web_vital: {
    name: string;
    value: number;
    page_path: string;
    connection: string;
  };

  // Shop events. Defined now, sent by the pages that exist today.
  product_viewed: {
    product_id: string;
    product_slug: string;
    category_slug?: string;
  };
  variant_selected: { product_slug: string; variant_id: string };
  // The full-screen photo viewer was opened (product photos or review photos).
  product_image_zoomed: { product_slug: string; source: "gallery" | "review" };
  // "Copy" on an Offers & gifts card (a code staff chose to show).
  product_offer_code_copied: { product_slug: string; code: string };
  collection_viewed: { category_slug: string; product_count: number };
  collection_sorted: { category_slug: string; sort: string };
  add_to_cart: { product_slug: string; variant_id: string };
  checkout_started: {
    item_count: number;
    total: number;
    /** "bag": paid straight from the bag, without the checkout page. */
    from?: "bag";
  };
  order_placed: {
    payment_method: "RAZORPAY" | "COD" | "PART_COD";
    total: number;
  };
  /** Razorpay opened for this order (the "Opened payment" funnel step). */
  payment_opened: { total: number };
  /** The order page showed it confirmed: paid, or cash on delivery placed. */
  purchase_completed: {
    /** So a repeat of the same order is never counted as a second sale. */
    order_number: string;
    payment_method: "RAZORPAY" | "COD" | "PART_COD";
    total: number;
  };
  payment_failed: { reason: string };

  // Pre-order events.
  preorder_clicked: { product_slug: string; variant_id: string };
  preorder_popup_shown: { tier: string };
  preorder_banner_clicked: { tier: string };
  preorder_placed: { tier: string; total: number };
  /** The Insider box in the bag or at checkout was used. */
  insider_box_opened: { signed_in: boolean };
  /** "Become an Insider" under the Insider price (owner, 2026-12-22). */
  insider_join_clicked: { from: "product_price" };

  // Blog events.
  blog_card_clicked: {
    post_slug: string;
    source: "home" | "waitlist" | "journal" | "post_more";
  };
  blog_nav_clicked: {
    target: "all_blogs" | "back_to_blogs";
    source: "home" | "waitlist" | "post";
  };
}

export type AnalyticsEventName = keyof AnalyticsEvents;
