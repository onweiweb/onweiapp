import {
  createInsiderLinkToken,
  insiderAddressUrl,
} from "../../insiders/insiderLink";
import { firstNameOf } from "./purposes";

/** The site's public address, for links in messages. */
export function publicSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.WEB_APP_URL ??
    "https://www.onwei.in"
  ).replace(/\/$/, "");
}

/**
 * Every value an Insider message can fill about one member. The address
 * links are left out when the link secret isn't set, so a template that
 * needs them is skipped rather than sent half-filled.
 */
export function insiderMessageValues(member: {
  id: string;
  fullName: string;
  email: string | null;
  insiderCode: string | null;
}): Record<string, string | undefined> {
  const secret = process.env.INSIDER_LINK_SECRET;
  let addressLink: string | undefined;
  let addressToken: string | undefined;
  try {
    addressToken = createInsiderLinkToken("address", member.id, secret);
    addressLink = insiderAddressUrl(member.id, publicSiteUrl(), secret);
  } catch {
    // No link secret: these two stay empty.
  }
  return {
    firstName: firstNameOf(member.fullName),
    fullName: member.fullName.trim() || undefined,
    email: member.email ?? undefined,
    insiderCode: member.insiderCode ?? undefined,
    addressLink,
    addressToken,
  };
}
