import type { Metadata } from "next";
import {
  INDIAN_STATES,
  getAccountSummary,
  checkoutEmailFor,
  getStoreSettings,
  listAddresses,
  getCardAddressForEntry,
  hasWhatsAppMarketingConsent,
  saveAddress,
} from "@onwei/core";
import { getSession } from "../../lib/session";
import { CheckoutShell } from "./_components/CheckoutShell";
import { CheckoutFlow } from "./_components/CheckoutFlow";
import type { AddressPrefill } from "@/_components/commerce/AddressForm";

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
  const [account, addresses, settings, whatsAppOffers] = await Promise.all([
    session ? getAccountSummary(session.customerId) : Promise.resolve(null),
    session ? listAddresses(session.customerId) : Promise.resolve([]),
    getStoreSettings(),
    session
      ? hasWhatsAppMarketingConsent(session.customerId)
      : Promise.resolve(false),
  ]);
  // No saved address yet: an Insider's card address is saved to their
  // account and shows as their selected address, with Edit (owner,
  // 2026-12-10). Only when they have none, so it happens once.
  const card =
    session && addresses.length === 0 && account?.insider
      ? await getCardAddressForEntry(account.insider.waitlistEntryId)
      : null;
  // Email for the order: the account's, else their signup's, else the one
  // on their last order (owner, 2026-12-11: phone and WEI sign-ins were asked
  // again).
  const contactEmail = account ? await checkoutEmailFor(account) : null;
  let cardPrefill: AddressPrefill | null = null;
  if (session && card?.address) {
    const saved = await saveAddress(session.customerId, {
      fullName: card.address.fullName,
      phone: card.address.phone,
      line1: card.address.line1,
      line2: card.address.line2 ?? undefined,
      city: card.address.city,
      state: card.address.state,
      postalCode: card.address.postalCode,
      isDefault: true,
    }).catch(() => null);
    if (saved?.ok) addresses.push(saved.address);
    // A card address that fails the address checks (say a PIN or state
    // typed oddly) still fills the form, so they only fix that field.
    else
      cardPrefill = {
        fullName: card.address.fullName,
        phone: card.address.phone,
        line1: card.address.line1,
        line2: card.address.line2 ?? null,
        city: card.address.city,
        state: card.address.state,
        postalCode: card.address.postalCode,
      };
  }

  return (
    <CheckoutShell>
      {/* Keyed by who's signed in: after signing in on this page the form
          starts over with their email and address (owner, 2026-12-11: it
          kept the empty values from before sign-in). */}
      <CheckoutFlow
        key={account?.id ?? "signed-out"}
        signedIn={Boolean(account)}
        account={
          account
            ? {
                name: account.name,
                email: account.emailVerified ? account.email : null,
                // Filled in at checkout, editable.
                contactEmail,
                phone: account.phoneVerified ? account.phone : null,
                // For the address form and Razorpay when they signed in with
                // email: their phone from the account, else Insider signup.
                contactPhone: account.phone ?? account.signup?.phone ?? null,
                whatsAppOffers,
              }
            : null
        }
        initialAddresses={addresses}
        cardPrefill={cardPrefill}
        initialMethod={
          pay === "cod" ? "COD" : pay === "part" ? "PART_COD" : "RAZORPAY"
        }
        states={INDIAN_STATES}
        cod={{
          fee: settings.codFee,
          min: settings.codMinOrder,
          max: settings.codMaxOrder,
        }}
        partCod={{
          fee: settings.partCodFee,
          advance: settings.partCodAdvance,
        }}
      />
    </CheckoutShell>
  );
}
