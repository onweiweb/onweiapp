// Copies each Insider's card address into their shop account as a saved
// address, for accounts that have none yet (owner, 2026-12-11: existing
// Insiders saw an empty address form at checkout). Checkout does the same for
// one shopper at a time; this catches up everyone who already has an account.
// Run from packages/core:
//
//   DIRECT_URL="<db>" npx tsx scripts/copy-card-addresses.ts
//
// Without --apply it only reports what it would do. Prints counts only, never
// names, phones or addresses.

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log('Put DIRECT_URL="<connection string>" in front of the command.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
const apply = process.argv.slice(2).includes("--apply");

const { prisma } = await import("@onwei/database");
const { saveAddress, validateAddress } =
  await import("../src/commerce/account");

const entries = await prisma.waitlistEntry.findMany({
  where: { cardAddress: { isNot: null } },
  select: { email: true, phone: true, cardAddress: true },
});

const counts = {
  cardAddresses: entries.length,
  noAccount: 0,
  alreadyHasAddress: 0,
  copied: 0,
  wouldCopy: 0,
  failedChecks: 0,
};
const failedFields: Record<string, number> = {};

for (const entry of entries) {
  const card = entry.cardAddress!;
  // Same matching as checkout: a verified email or phone on an active account.
  const or: object[] = [];
  if (entry.email)
    or.push({
      email: { equals: entry.email, mode: "insensitive" },
      emailVerifiedAt: { not: null },
    });
  if (entry.phone)
    or.push({ phone: entry.phone, phoneVerifiedAt: { not: null } });
  const customers = or.length
    ? await prisma.customer.findMany({
        where: { OR: or, status: "ACTIVE", deletedAt: null },
        select: {
          id: true,
          _count: { select: { addresses: { where: { deletedAt: null } } } },
        },
      })
    : [];
  if (customers.length === 0) {
    counts.noAccount++;
    continue;
  }
  const input = {
    fullName: card.fullName,
    phone: card.phone,
    line1: card.line1,
    line2: card.line2 ?? undefined,
    city: card.city,
    state: card.state,
    postalCode: card.postalCode,
    isDefault: true,
  };
  const checked = validateAddress(input);
  if (!checked.ok) {
    counts.failedChecks++;
    const key = checked.fields.join("+");
    failedFields[key] = (failedFields[key] ?? 0) + 1;
    continue;
  }
  for (const customer of customers) {
    if (customer._count.addresses > 0) {
      counts.alreadyHasAddress++;
      continue;
    }
    if (!apply) {
      counts.wouldCopy++;
      continue;
    }
    const saved = await saveAddress(customer.id, input);
    if (saved.ok) counts.copied++;
  }
}

console.log(counts);
if (Object.keys(failedFields).length)
  console.log(
    "Card addresses that fail the address checks, by field:",
    failedFields,
  );
if (!apply) console.log("Dry run. Add --apply to copy.");
await prisma.$disconnect();
