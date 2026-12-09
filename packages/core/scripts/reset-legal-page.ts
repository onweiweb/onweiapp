// Puts the standard text from src/legal/defaultLegalContent.ts on a legal
// page (privacy, terms or warranty), replacing what's there. Run from
// packages/core:
//
//   DIRECT_URL="<db>" npx tsx scripts/reset-legal-page.ts warranty
//
// Without --apply it only says what it would do.
const slug = process.argv[2];
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url || !slug) {
  console.log(
    'Usage: DIRECT_URL="<connection string>" npx tsx scripts/reset-legal-page.ts warranty [--apply]',
  );
  process.exit(1);
}
process.env.DATABASE_URL = url;
const { resetLegalPage } = await import("../src/legal/legalPage");
const { DEFAULT_LEGAL_PAGES } =
  await import("../src/legal/defaultLegalContent");
const page = DEFAULT_LEGAL_PAGES.find((p) => p.slug === slug);
if (!page) {
  console.log(`No standard text for "${slug}".`);
  process.exit(1);
}
console.log(`Database: ${new URL(url).hostname}`);
if (!process.argv.includes("--apply")) {
  console.log(
    `Would replace the ${page.title} page with ${page.sections.length} standard points. Add --apply to do it.`,
  );
  process.exit(0);
}
await resetLegalPage(slug);
console.log(`Done: ${page.title} now has the standard text.`);
process.exit(0);
