// Read-only check of every online order's payments and refunds (owner,
// 2026-12-10, after the double-report refunds). Prints order numbers, amounts,
// methods, times and refund notes only: no names, emails, phones or addresses.
// Run from packages/core:
//
//   DIRECT_URL="<prod>" npx tsx scripts/payment-check.ts
//
// Changes nothing.

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log('Put DIRECT_URL="<connection string>" in front of the command.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
const { prisma } = await import("@onwei/database");
console.log(`Database: ${new URL(url).hostname}\n`);

const ist = (d: Date | null | undefined) =>
  d
    ? d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour12: false,
      })
    : "-";

const orders = await prisma.order.findMany({
  where: { paymentMethod: "RAZORPAY" },
  orderBy: { placedAt: "asc" },
  select: {
    id: true,
    orderNumber: true,
    status: true,
    total: true,
    placedAt: true,
    paidAt: true,
    needsAttention: true,
    payments: {
      orderBy: { createdAt: "asc" },
      select: {
        providerPaymentId: true,
        providerOrderId: true,
        method: true,
        amount: true,
        refundedAmount: true,
        status: true,
        createdAt: true,
      },
    },
    refunds: {
      orderBy: { createdAt: "asc" },
      select: {
        amount: true,
        status: true,
        note: true,
        createdByStaffId: true,
        createdAt: true,
        paymentId: true,
      },
    },
    statusHistory: {
      orderBy: { createdAt: "asc" },
      select: { status: true, note: true, changedBy: true, createdAt: true },
    },
  },
});

for (const o of orders) {
  const paid = o.payments
    .filter((p) => p.status === "SUCCESS" || p.status === "REFUNDED")
    .reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount), 0);
  const owed = Number(o.total) - paid;
  console.log(
    `${o.orderNumber}  ${o.status}  total ${Number(o.total)}  kept ${paid}  ${owed > 0.5 ? `OWED ${owed}` : "fully paid"}`,
  );
  console.log(`  placed ${ist(o.placedAt)}  paid ${ist(o.paidAt)}`);
  if (o.needsAttention) console.log(`  attention: ${o.needsAttention}`);
  for (const p of o.payments)
    console.log(
      `  payment ${p.providerPaymentId}  ${p.method ?? "?"}  ${Number(p.amount)}  ${p.status}  refunded ${Number(p.refundedAmount)}  at ${ist(p.createdAt)}  (razorpay order ${p.providerOrderId ?? "-"})`,
    );
  for (const r of o.refunds)
    console.log(
      `  refund ${Number(r.amount)}  ${r.status}  by ${r.createdByStaffId ? "staff" : "system/customer"}  at ${ist(r.createdAt)}  note: ${r.note ?? "-"}`,
    );
  for (const h of o.statusHistory)
    console.log(
      `  history ${h.status}  by ${h.changedBy.startsWith("customer:") ? "customer" : h.changedBy === "system" ? "system" : "staff/courier"}  at ${ist(h.createdAt)}  ${h.note ?? ""}`,
    );
  console.log("");
}
console.log(`${orders.length} online orders.`);
process.exit(0);
