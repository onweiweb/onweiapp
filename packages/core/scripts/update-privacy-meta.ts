// Privacy page, Cookies section (2026-12-16): says what Meta now receives
// since the Meta tracking round (every shop step, from the browser and our
// server, with hashed name, city, state and PIN as well as email and phone).
// Changes only that one paragraph and leaves the rest of the page alone.
// Run from packages/core. Without --apply it only shows what it would change:
//
//   DIRECT_URL="<db>" npx tsx scripts/update-privacy-meta.ts
//   DIRECT_URL="<db>" npx tsx scripts/update-privacy-meta.ts --apply
//
// Safe to run twice: the second run finds nothing to change. The page shows
// the new text within an hour, or at once after any Save in admin (or set
// WEB_APP_URL and REVALIDATE_SECRET to have this script refresh it).
import dns from "node:dns";

// Some networks refuse to look up Neon addresses: ask Google DNS instead.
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

const OLD =
  "Unless you decline, Meta receives the pages you visit on onwei.in and, when you sign up, a scrambled (hashed) copy of your email address and phone number so it can match the signup to an ad. Meta cannot read your details from the hashed copy. If you decline, nothing more is sent to Meta.";

const NEW =
  "Unless you decline, Meta receives the pages and products you view on onwei.in, what you search for, add to your bag and buy, and, when you sign up, sign in, contact us or order, a scrambled (hashed) copy of your email address, phone number, name, city, state, PIN code and our customer number for you. This lets Meta tell which ads led to a visit or a sale. We send it from your browser and from our own servers. Meta cannot read your details from the hashed copy. If you decline, nothing more is sent to Meta.";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log(
    'Usage: DIRECT_URL="<connection string>" npx tsx scripts/update-privacy-meta.ts [--apply]',
  );
  process.exit(1);
}
process.env.DATABASE_URL = url;
const apply = process.argv.includes("--apply");
const { prisma } = await import("@onwei/database");

console.log(`Database: ${new URL(url).hostname}`);
const page = await prisma.legalPage.findUnique({
  where: { slug: "privacy" },
  select: {
    id: true,
    sections: { select: { id: true, heading: true, body: true } },
  },
});
if (!page) {
  console.log("No Privacy page on this database yet. Nothing to do.");
  process.exit(0);
}
const done = page.sections.find((s) => s.body.includes(NEW));
if (done) {
  console.log(`Already up to date ("${done.heading}"). Nothing to do.`);
  process.exit(0);
}
const target = page.sections.find((s) => s.body.includes(OLD));
if (!target) {
  console.log(
    "Couldn't find the old Meta sentence: the page was edited in admin. Paste this into the Cookies point by hand (admin, Legal pages, Privacy):\n",
  );
  console.log(NEW);
  process.exit(1);
}
console.log(`Section: "${target.heading}"`);
console.log(`\nOld:\n${OLD}\n\nNew:\n${NEW}\n`);
if (!apply) {
  console.log("Dry run. Add --apply to save it.");
  process.exit(0);
}
await prisma.$transaction([
  prisma.legalSection.update({
    where: { id: target.id },
    data: { body: target.body.replace(OLD, NEW) },
  }),
  // The page's "last updated" date moves with the change.
  prisma.legalPage.update({
    where: { id: page.id },
    data: { updatedAt: new Date() },
  }),
]);
console.log("Saved.");

const webAppUrl = process.env.WEB_APP_URL;
const secret = process.env.REVALIDATE_SECRET;
if (webAppUrl && secret) {
  const response = await fetch(`${webAppUrl}/api/revalidate`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({ tag: "catalog" }),
  }).catch(() => null);
  console.log(
    response?.ok
      ? "The live page is refreshed."
      : "Couldn't refresh the live page: it updates within an hour.",
  );
} else {
  console.log(
    "The live page updates within an hour (or press Save on any page in admin to refresh it now).",
  );
}
await prisma.$disconnect();
process.exit(0);
