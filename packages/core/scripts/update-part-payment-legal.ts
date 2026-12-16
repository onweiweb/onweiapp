// Part payment and cash on delivery on pre-orders (owner, 2026-12-16): puts
// the new payment wording on the live legal pages, sentence by sentence, so
// anything staff edited in admin Legal pages stays as it is:
// - Terms, "Pre-orders": a pre-order can also be paid by cash on delivery or
//   part payment, and refunds go back for what was paid online,
// - Shipping, Cancellation and Refunds, "Payment": what part payment is and
//   that the advance is refunded on a cancel or a refused parcel.
// The new text matches src/legal/defaultLegalContent.ts.
// Run from packages/core. Without --apply it only lists what it would change:
//
//   DIRECT_URL="<db>" npx tsx scripts/update-part-payment-legal.ts
//   DIRECT_URL="<db>" npx tsx scripts/update-part-payment-legal.ts --apply
//
// Safe to run twice: the second run finds nothing to change. A sentence that
// isn't found (edited in admin) is listed so it can be changed by hand.
// Pages pick up the new text within about a minute.
import dns from "node:dns";

// Some networks refuse to look up Neon addresses: ask Google DNS instead
// (same fallback as packages/database/scripts/apply-migrations.mjs).
const resolver = new dns.Resolver();
resolver.setServers(["8.8.8.8", "1.1.1.1"]);
const systemLookup = dns.lookup;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(dns as any).lookup = (host: string, options: any, cb: any) => {
  if (typeof options === "function") [cb, options] = [options, {}];
  if (typeof options === "number") options = { family: options };
  if (!String(host).endsWith(".neon.tech"))
    return systemLookup(host, options, cb);
  resolver.resolve4(host, (err, addrs) => {
    if (err || !addrs.length) return systemLookup(host, options, cb);
    if (options?.all)
      return cb(
        null,
        addrs.map((a) => ({ address: a, family: 4 })),
      );
    cb(null, addrs[0], 4);
  });
};

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log(
    'No database given. Put DIRECT_URL="<connection string>" in front of the command.',
  );
  process.exit(1);
}
process.env.DATABASE_URL = url;
const { prisma } = await import("@onwei/database");
const apply = process.argv.includes("--apply");
console.log(`Database: ${new URL(url).hostname}`);
console.log(apply ? "Applying changes.\n" : "Dry run, nothing is saved.\n");

interface Change {
  page: string;
  heading: string;
  from: string;
  to: string;
}

const CHANGES: Change[] = [
  {
    page: "terms",
    heading: "Pre-orders",
    from: "A pre-order is paid in full when you order, and the price",
    to: "A pre-order is paid in full when you order (or, when offered at checkout, by cash on delivery or part payment), and the price",
  },
  {
    page: "terms",
    heading: "Pre-orders",
    from: "We refund the amount you paid to your original payment method.",
    to: "We refund the amount you paid online to your original payment method.",
  },
  {
    page: "refunds",
    heading: "Payment",
    from: "Pre-orders are paid in full when you order. When cash on delivery is offered, it is shown at checkout with any fee.",
    to: "When cash on delivery is offered, it is shown at checkout with any fee. Part payment, when offered, means you pay a small advance online to confirm the order and the rest in cash or UPI when it arrives. If the order is cancelled, or the parcel is refused at delivery and comes back to us, the advance is refunded in full to your original payment method.",
  },
];

let changed = 0;
const byHand: string[] = [];
for (const change of CHANGES) {
  const where = `${change.page} > ${change.heading}`;
  const section = await prisma.legalSection.findFirst({
    where: { heading: change.heading, page: { slug: change.page } },
    select: { id: true, body: true },
  });
  if (!section) {
    byHand.push(`${where}: section not found`);
    continue;
  }
  if (section.body.includes(change.to)) {
    console.log(`Already done: ${where}`);
    continue;
  }
  if (!section.body.includes(change.from)) {
    byHand.push(`${where}: "${change.from}" not found (edited in admin?)`);
    continue;
  }
  console.log(`${apply ? "Changed" : "Would change"}: ${where}`);
  console.log(`  was: ${change.from}`);
  console.log(`  now: ${change.to}\n`);
  if (apply) {
    await prisma.legalSection.update({
      where: { id: section.id },
      data: { body: section.body.replace(change.from, change.to) },
    });
  }
  changed++;
}

console.log(
  `\n${changed} sentence${changed === 1 ? "" : "s"} ${apply ? "changed" : "to change"}.`,
);
if (byHand.length) {
  console.log("\nChange these by hand in admin Legal pages:");
  for (const line of byHand) console.log(`- ${line}`);
}
if (!apply && changed) console.log("Add --apply to save.");
await prisma.$disconnect();
process.exit(0);
