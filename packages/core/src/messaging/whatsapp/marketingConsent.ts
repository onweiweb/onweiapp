import { prisma } from "@onwei/database";
import { getCurrentConsentVersion } from "../../legal/consentVersion";

/**
 * "Send me offers and news on WhatsApp" ticked at checkout (owner,
 * 2026-12-11). Saved once per customer as a MARKETING consent record, with
 * the Privacy Policy version they saw. Replying STOP on WhatsApp withdraws it
 * (WhatsAppOptOut, checked before every send). Never throws: the order goes
 * through either way.
 */
export async function recordWhatsAppMarketingConsent(
  customerId: string,
  ipAddress?: string | null,
): Promise<boolean> {
  try {
    const existing = await prisma.consentLog.findFirst({
      where: { customerId, consentType: "MARKETING" },
      select: { id: true },
    });
    if (existing) return false;
    await prisma.consentLog.create({
      data: {
        customerId,
        consentType: "MARKETING",
        version: await getCurrentConsentVersion(["privacy"]),
        ipAddress: ipAddress ?? undefined,
      },
    });
    return true;
  } catch (error) {
    console.error("[whatsapp] marketing consent not saved", error);
    return false;
  }
}

/** Whether this customer already agreed (the checkout box hides then). */
export async function hasWhatsAppMarketingConsent(
  customerId: string,
): Promise<boolean> {
  const row = await prisma.consentLog.findFirst({
    where: { customerId, consentType: "MARKETING" },
    select: { id: true },
  });
  return Boolean(row);
}
