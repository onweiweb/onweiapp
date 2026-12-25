/**
 * WhatsApp order buttons end in `/account/orders/{{1}}`. For a while admin
 * filled that blank with the full order link (2026-12-25), so customers got
 * `/account/orders/https://www.onwei.in/account/orders/ONW1021` and a "Page
 * not found". This finds the order number in such a link so the proxy can
 * send them to the right page. Anything else under /account/orders that
 * isn't an order number goes to My Account, which lists their orders.
 *
 * Returns the path to send them to, or null when the link is fine as it is.
 * The answer depends only on the link, never on who is signed in.
 */
const ORDER_NUMBER = /^ONW\d+$/;
const PREFIX = "/account/orders/";

export function orderLinkRescue(pathname: string): string | null {
  if (!pathname.startsWith(PREFIX)) return null;
  let rest = pathname.slice(PREFIX.length);
  try {
    rest = decodeURIComponent(rest);
  } catch {
    // A broken % sequence: look at it as it is.
  }
  rest = rest.replace(/\/+$/, "");
  if (rest === "" || ORDER_NUMBER.test(rest)) return null;
  const found = rest.match(/ONW\d+/gi);
  const last = found?.[found.length - 1];
  return last ? `${PREFIX}${last.toUpperCase()}` : "/account";
}
