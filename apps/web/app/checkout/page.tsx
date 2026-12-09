import type { Metadata } from "next";
import {
  INDIAN_STATES,
  getAccountSummary,
  getStoreSettings,
  listAddresses,
  getCardAddressForEntry,
} from "@onwei/core";
import { getSession } from "../../lib/session";
import { CheckoutShell } from "./_components/CheckoutShell";
import { CheckoutFlow } from "./_components/CheckoutFlow";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ pay?: string }>;
}) {
  const [session, { pay }] = await Promise.all([getSession(), searchParams]);
  const [account, addresses, settings] = await Promise.all([
    session ? getAccountSummary(session.customerId) : Promise.resolve(null),
    session ? listAddresses(session.customerId) : Promise.resolve([]),
    getStoreSettings(),
  ]);
  // No saved address yet: an Insider's card address fills the form, ready
  // to use with one tap (owner, 2026-12-10).
  const card =
    addresses.length === 0 && account?.insider
      ? await getCardAddressForEntry(account.insider.waitlistEntryId)
      : null;
  const suggestedAddress = card?.address
    ? {
        fullName: card.address.fullName,
        phone: card.address.phone,
        line1: card.address.line1,
        line2: card.address.line2,
        city: card.address.city,
        state: card.address.state,
        postalCode: card.address.postalCode,
      }
    : null;

  return (
    <CheckoutShell>
      <CheckoutFlow
        signedIn={Boolean(account)}
        account={
          account
            ? {
                name: account.name,
                email: account.emailVerified ? account.email : null,
                phone: account.phoneVerified ? account.phone : null,
              }
            : null
        }
        initialAddresses={addresses}
        suggestedAddress={suggestedAddress}
        preferCod={pay === "cod"}
        states={INDIAN_STATES}
        cod={{
          enabled: settings.codEnabled,
          fee: settings.codFee,
          min: settings.codMinOrder,
          max: settings.codMaxOrder,
        }}
      />
    </CheckoutShell>
  );
}
