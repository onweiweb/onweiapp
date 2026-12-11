// How long sign-in codes take, from the message logs (owner, 2026-12-11:
// shoppers said logging in from the bag took about 30 seconds). Read only.
// Prints timings and counts, never phone numbers or codes.
// Run from packages/core:
//
//   DIRECT_URL="<db>" npx tsx scripts/sign-in-speed.ts [days]

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log('Put DIRECT_URL="<connection string>" in front of the command.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
const days = Number(process.argv[2] ?? 3) || 3;
const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const { prisma } = await import("@onwei/database");

function stats(label: string, ms: number[]) {
  if (ms.length === 0) {
    console.log(`${label}: none`);
    return;
  }
  const sorted = [...ms].sort((a, b) => a - b);
  const at = (p: number) =>
    (
      sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]! / 1000
    ).toFixed(1) + "s";
  console.log(
    `${label}: ${sorted.length} | half under ${at(0.5)} | 90% under ${at(0.9)} | slowest ${at(1)} | over 10s: ${sorted.filter((x) => x > 10000).length}`,
  );
}

const whatsapp = await prisma.whatsAppMessage.findMany({
  where: { purpose: "SIGN_IN_CODE", createdAt: { gte: since } },
  select: {
    createdAt: true,
    sentAt: true,
    failedAt: true,
    deliveredAt: true,
    status: true,
    failureCode: true,
  },
});
console.log(`\nWhatsApp sign-in codes, last ${days} days`);
stats(
  "  Our server asking Gupshup to send (tap to answer)",
  whatsapp.flatMap((m) => {
    const done = m.sentAt ?? m.failedAt;
    return done ? [done.getTime() - m.createdAt.getTime()] : [];
  }),
);
stats(
  "  Sent to arriving on the phone",
  whatsapp
    .filter((m) => m.sentAt && m.deliveredAt)
    .map((m) => m.deliveredAt!.getTime() - m.sentAt!.getTime()),
);
const byStatus: Record<string, number> = {};
for (const m of whatsapp) {
  const key = m.status + (m.failureCode ? ` (${m.failureCode})` : "");
  byStatus[key] = (byStatus[key] ?? 0) + 1;
}
console.log("  By result:", byStatus);

const sms = await prisma.smsMessage.findMany({
  where: { createdAt: { gte: since } },
  select: {
    createdAt: true,
    sentAt: true,
    failedAt: true,
    deliveredAt: true,
    status: true,
  },
});
console.log(`\nSMS (all kinds), last ${days} days`);
stats(
  "  Our server asking MSG91 to send",
  sms.flatMap((m) => {
    const done = m.sentAt ?? m.failedAt;
    return done ? [done.getTime() - m.createdAt.getTime()] : [];
  }),
);
stats(
  "  Sent to arriving on the phone",
  sms
    .filter((m) => m.sentAt && m.deliveredAt)
    .map((m) => m.deliveredAt!.getTime() - m.sentAt!.getTime()),
);
const smsStatus: Record<string, number> = {};
for (const m of sms) smsStatus[m.status] = (smsStatus[m.status] ?? 0) + 1;
console.log("  By result:", smsStatus);

const challenges = await prisma.otpChallenge.findMany({
  where: { createdAt: { gte: since }, purpose: "LOGIN" },
  select: { channel: true, consumedAt: true },
});
const used: Record<string, string> = {};
for (const channel of ["EMAIL", "SMS", "WHATSAPP"]) {
  const all = challenges.filter((c) => c.channel === channel);
  used[channel] =
    `${all.filter((c) => c.consumedAt).length} of ${all.length} codes used`;
}
console.log("\nSign-in codes asked for, and how many were used:", used);
await prisma.$disconnect();
