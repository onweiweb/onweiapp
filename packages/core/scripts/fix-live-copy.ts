// One-off clean-up of shopper-facing text found on the live site (2026-12-11):
// - product text: spelling slips carried over from the client's sheets
//   (cushioining, betterr, rubberr, Doesnt), in every product field and FAQ,
// - Privacy: the "[Grievance officer name]" blank,
// - Terms: the Pre-orders section that still describes the old reserve and
//   balance, and the "pre-order reserve" gateway fee sentence,
// - Refunds: square brackets left around numbers ("[2 working days]"),
// - Privacy: marketing covers WhatsApp offers too, with STOP to opt out,
// - every shopper-facing admin@onwei.in becomes support@onwei.in (owner,
//   2026-12-11): legal pages, product text and FAQs. Anything else in the
//   database that still says admin@ is listed at the end, not changed.
// Run from packages/core. Without --apply it only lists what it would change:
//
//   DIRECT_URL="<db>" npx tsx scripts/fix-live-copy.ts
//   DIRECT_URL="<db>" npx tsx scripts/fix-live-copy.ts --apply
//
// Safe to run twice: the second run finds nothing to change. Pages pick up
// the new text within about a minute (their caches expire on their own).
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
const { DEFAULT_LEGAL_PAGES } =
  await import("../src/legal/defaultLegalContent");
const apply = process.argv.includes("--apply");
console.log(`Database: ${new URL(url).hostname}`);
console.log(apply ? "Applying changes.\n" : "Dry run, nothing is saved.\n");

const TYPOS: [RegExp, string][] = [
  [/\bcushioining\b/g, "cushioning"],
  [/\bCushioining\b/g, "Cushioning"],
  [/\bbetterr\b/g, "better"],
  [/\bBetterr\b/g, "Better"],
  [/\brubberr\b/g, "rubber"],
  [/\bRubberr\b/g, "Rubber"],
  [/\bDoesnt\b/g, "Doesn't"],
  [/\bdoesnt\b/g, "doesn't"],
  [/\badmin@onwei\.in\b/g, "support@onwei.in"],
];
const fixTypos = (text: string) =>
  TYPOS.reduce((t, [find, put]) => t.replace(find, put), text);

let changes = 0;
const show = (where: string, before: string, after: string) => {
  changes += 1;
  // Show the part that changes, not the start of a long field.
  let at = 0;
  while (at < before.length && before[at] === after[at]) at += 1;
  const from = Math.max(0, at - 60);
  const cut = (s: string) =>
    `${from > 0 ? "..." : ""}${s.slice(from, from + 200).replace(/\n/g, " ")}${s.length > from + 200 ? "..." : ""}`;
  console.log(
    `- ${where}\n    before: ${cut(before)}\n    after:  ${cut(after)}`,
  );
};

// Products: every text, list and JSON field.
const STRING_FIELDS = [
  "name",
  "description",
  "whoThisIsFor",
  "careInstructions",
  "subtitle",
  "warrantyText",
  "ratingNote",
  "preorderNote",
  "shippingText",
  "metaTitle",
  "metaDescription",
] as const;
const JSON_FIELDS = [
  "specs",
  "featureChips",
  "ratings",
  "compareRows",
] as const;

const products = await prisma.product.findMany({ where: { deletedAt: null } });
for (const product of products) {
  const data: Record<string, unknown> = {};
  for (const field of STRING_FIELDS) {
    const value = product[field];
    if (typeof value === "string" && fixTypos(value) !== value) {
      data[field] = fixTypos(value);
      show(`${product.name}: ${field}`, value, fixTypos(value));
    }
  }
  const tags = product.highlightTags.map(fixTypos);
  if (tags.join("\n") !== product.highlightTags.join("\n")) {
    data.highlightTags = tags;
    show(
      `${product.name}: highlightTags`,
      product.highlightTags.join(" | "),
      tags.join(" | "),
    );
  }
  for (const field of JSON_FIELDS) {
    const value = product[field];
    if (value == null) continue;
    const before = JSON.stringify(value);
    const after = fixTypos(before);
    if (after !== before) {
      data[field] = JSON.parse(after);
      show(`${product.name}: ${field}`, before, after);
    }
  }
  if (apply && Object.keys(data).length) {
    await prisma.product.update({ where: { id: product.id }, data });
  }
}

const faqs = await prisma.faq.findMany();
for (const faq of faqs) {
  const question = fixTypos(faq.question);
  const answer = fixTypos(faq.answer);
  if (question !== faq.question) show("FAQ question", faq.question, question);
  if (answer !== faq.answer)
    show(`FAQ answer (${faq.question})`, faq.answer, answer);
  if (apply && (question !== faq.question || answer !== faq.answer)) {
    await prisma.faq.update({
      where: { id: faq.id },
      data: { question, answer },
    });
  }
}

const categories = await prisma.category.findMany();
for (const category of categories) {
  const points = category.trustPoints.map(fixTypos);
  if (points.join("\n") !== category.trustPoints.join("\n")) {
    show(
      `${category.name}: trust points`,
      category.trustPoints.join(" | "),
      points.join(" | "),
    );
    if (apply) {
      await prisma.category.update({
        where: { id: category.id },
        data: { trustPoints: points },
      });
    }
  }
}

// Legal pages.
const defaultTermsPreorders = DEFAULT_LEGAL_PAGES.find(
  (p) => p.slug === "terms",
)?.sections.find((s) => s.heading === "Pre-orders")?.body;
if (!defaultTermsPreorders)
  throw new Error("Standard Terms text has no Pre-orders section.");

const pages = await prisma.legalPage.findMany({ include: { sections: true } });
for (const page of pages) {
  if (page.intro && fixTypos(page.intro) !== page.intro) {
    show(`${page.title}: intro`, page.intro, fixTypos(page.intro));
    if (apply) {
      await prisma.legalPage.update({
        where: { id: page.id },
        data: { intro: fixTypos(page.intro) },
      });
    }
  }
  for (const section of page.sections) {
    let body = fixTypos(section.body);
    if (page.slug === "privacy") {
      // WhatsApp offers ticked at checkout (owner, 2026-12-11).
      body = body.replace(
        "We send marketing emails only if you opted in. Every marketing email has an unsubscribe link.",
        "We send marketing emails and WhatsApp messages only if you opted in. Every marketing email has an unsubscribe link, and you can reply STOP to any WhatsApp message to stop them.",
      );
      body = body.replace(
        /Our grievance officer is \[Grievance officer name\], reachable at the same address\./,
        "Our Grievance Officer's name and contact details are on our Contact page.",
      );
    }
    if (page.slug === "terms") {
      if (section.heading === "Pre-orders" && /reserve|balance/i.test(body)) {
        body = defaultTermsPreorders;
      }
      body = body.replace(
        / ?Cash refunds of a pre-order reserve exclude the payment gateway fee\./,
        "",
      );
    }
    if (page.slug === "refunds") {
      body = body.replace(/\[(\d[^\]]*)\]/g, "$1");
    }
    if (body !== section.body) {
      show(`${page.title}: ${section.heading}`, section.body, body);
      if (apply) {
        await prisma.legalSection.update({
          where: { id: section.id },
          data: { body },
        });
      }
    }
    const left = body.match(/\[[A-Za-z][^\]]{2,60}\]/g);
    if (left) {
      console.log(
        `  Note, still a blank to fill in admin: ${page.title} > ${section.heading}: ${left.join(", ")}`,
      );
    }
  }
}

// Report anything else that still shows admin@ (settings, content blocks,
// message templates), so it can be changed in admin. Old orders, logs and
// staff accounts are left out.
const columns = await prisma.$queryRawUnsafe<
  { table_name: string; column_name: string }[]
>(
  `select table_name, column_name from information_schema.columns
   where table_schema = 'public' and data_type in ('text', 'character varying', 'jsonb', 'ARRAY')
   and table_name not in ('_prisma_migrations', 'StaffUser', 'AuditLog', 'Order', 'OrderStatusHistory',
     'EmailLog', 'WhatsAppMessage', 'SmsMessage', 'NewsletterDelivery', 'Customer', 'WaitlistEntry')`,
);
for (const { table_name, column_name } of columns) {
  const rows = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `select count(*)::int as n from "${table_name}" where "${column_name}"::text ilike '%admin@onwei.in%'`,
  );
  if (rows[0] && rows[0].n > 0) {
    console.log(
      `  Still says admin@onwei.in: ${table_name}.${column_name} (${rows[0].n} row(s)). Change it in admin if shoppers see it.`,
    );
  }
}

console.log(
  changes === 0
    ? "\nNothing to change."
    : apply
      ? `\nDone: ${changes} change(s) saved.`
      : `\n${changes} change(s) found. Add --apply to save them.`,
);
await prisma.$disconnect();
process.exit(0);
