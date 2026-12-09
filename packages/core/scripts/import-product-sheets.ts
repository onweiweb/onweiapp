// Loads the client's product sheets into a database. Run from packages/core:
//
//   DATABASE_URL="<db>" npx tsx scripts/import-product-sheets.ts \
//     --pilates "<Pilates sheet>.csv" --pickleball "<Pickleball sheet>.csv" \
//     --remove-others --campaign --trust-from pickleball
//
// Without --apply it only prints what it would do. Add --apply to write.
// --live makes the products visible straight away (default: drafts, except
// products that are already live). --stock N is for the dev database only.
import { readFileSync } from "node:fs";
import { readProductSheet } from "../src/catalog/productSheet";
import { importProductSheets } from "../src/catalog/importProductSheet";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};

const plans = (["pilates", "pickleball"] as const)
  .map((categorySlug) => ({ categorySlug, file: value(categorySlug) }))
  .filter((p): p is { categorySlug: "pilates" | "pickleball"; file: string } =>
    Boolean(p.file),
  )
  .map(({ categorySlug, file }) => ({
    categorySlug,
    products: readProductSheet(readFileSync(file, "utf8")),
  }));

if (plans.length === 0) {
  console.log("Pass --pilates <csv> and/or --pickleball <csv>.");
  process.exit(1);
}

const stock = value("stock");
const lines = await importProductSheets(plans, {
  apply: flag("apply"),
  live: flag("live"),
  removeOthers: flag("remove-others"),
  addToCampaign: flag("campaign"),
  trustFrom: value("trust-from"),
  stock: stock === undefined ? undefined : Number(stock),
});
console.log(flag("apply") ? "Done:" : "Dry run, nothing changed. Would:");
for (const line of lines) console.log(`  ${line}`);
process.exit(0);
