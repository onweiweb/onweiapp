import { prisma } from "@onwei/database";

/**
 * The best email for an order's customer: the one on the order, else the
 * account's, else their Insider or waitlist signup (matched by phone). Orders
 * placed before checkout asked for an email (2026-12-10) can have none on
 * the order itself. Null when there's none anywhere.
 */
export async function orderEmailAddress(orderId: string): Promise<{
  email: string | null;
  name: string | null;
} | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      contactEmail: true,
      contactPhone: true,
      customer: { select: { email: true, phone: true, name: true } },
    },
  });
  if (!order) return null;
  const name = order.customer?.name ?? null;
  const direct = order.contactEmail ?? order.customer?.email ?? null;
  if (direct) return { email: direct, name };
  const phone = order.contactPhone ?? order.customer?.phone ?? null;
  if (!phone) return { email: null, name };
  const entry = await prisma.waitlistEntry.findUnique({
    where: { phone },
    select: { email: true, fullName: true },
  });
  return { email: entry?.email ?? null, name: name ?? entry?.fullName ?? null };
}
