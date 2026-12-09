// Sets the shipper box for Pilates and Pickleball (owner, 2026-12-10) and
// fills each product's weight from its "Weight" spec (e.g. "1.6 kg",
// "225g ± 10g") where none is set, so courier bookings use real numbers.
// Run from packages/core:
//
//   DIRECT_URL="<db>" npx tsx scripts/set-shipping.ts --pilates-box-grams 150 --pickleball-box-grams 200
//
// The --*-box-grams values are each empty box's weight in grams; they can be
// left out when the category already has one. Without --apply it only says
// what it would do.

const INCH = 2.54;
// Owner's sizes, in inches: Pilates 26 x 6 x 6, Pickleball 25 x 17 x 4.
const BOXES = [
  { slug: "pilates", inches: [26, 6, 6] },
  { slug: "pickleball", inches: [25, 17, 4] },
] as const;

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.log('Put DIRECT_URL="<connection string>" in front of the command.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const value = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};

const { prisma, Prisma } = await import("@onwei/database");
const { checkShipperBox } = await import("../src/admin/productDelivery");

/** "1.6 kg" -> 1600, "225g ± 10g" -> 225, anything else -> null. */
function gramsFrom(text: string): number | null {
  const match = /(\d+(?:\.\d+)?)\s*(kg|g)\b/i.exec(text);
  if (!match) return null;
  const n = Number(match[1]);
  return Math.round(match[2]!.toLowerCase() === "kg" ? n * 1000 : n);
}

console.log(`Database: ${new URL(url).hostname}`);
let problems = 0;

for (const box of BOXES) {
  const category = await prisma.category.findUnique({
    where: { slug: box.slug },
  });
  if (!category) {
    console.log(`No ${box.slug} category, skipped.`);
    problems++;
    continue;
  }
  const [lengthCm, widthCm, heightCm] = box.inches.map(
    (inch) => Math.round(inch * INCH * 10) / 10,
  ) as [number, number, number];
  const typed = value(`${box.slug}-box-grams`);
  const weightGrams =
    typed !== undefined ? Number(typed) : (category.boxWeightGrams ?? null);
  if (weightGrams === null) {
    console.log(
      `${category.name}: add the empty box weight, e.g. --${box.slug}-box-grams 150`,
    );
    problems++;
    continue;
  }
  const shipper = { lengthCm, widthCm, heightCm, weightGrams };
  const problem = checkShipperBox(shipper);
  if (problem) {
    console.log(`${category.name}: ${problem}`);
    problems++;
    continue;
  }
  console.log(
    `${category.name} box: ${lengthCm} x ${widthCm} x ${heightCm} cm (${box.inches.join(" x ")} in), empty ${weightGrams} g`,
  );
  if (apply) {
    await prisma.$transaction(async (tx) => {
      await tx.category.update({
        where: { id: category.id },
        data: {
          boxLengthCm: new Prisma.Decimal(lengthCm),
          boxWidthCm: new Prisma.Decimal(widthCm),
          boxHeightCm: new Prisma.Decimal(heightCm),
          boxWeightGrams: weightGrams,
        },
      });
      await tx.auditLog.create({
        data: {
          actorType: "SYSTEM",
          action: "category.shipperBox",
          entityType: "Category",
          entityId: category.id,
          afterState: { ...shipper, source: "set-shipping script" },
        },
      });
    });
  }

  const products = await prisma.product.findMany({
    where: { categoryId: category.id, deletedAt: null },
    select: {
      id: true,
      name: true,
      specs: true,
      variants: { select: { id: true, weightGrams: true } },
    },
  });
  for (const product of products) {
    const specs = Array.isArray(product.specs)
      ? (product.specs as { label?: string; value?: string }[])
      : [];
    const spec = specs.find((s) => s.label?.trim().toLowerCase() === "weight");
    const grams = spec?.value ? gramsFrom(spec.value) : null;
    const missing = product.variants.filter((v) => v.weightGrams === null);
    if (missing.length === 0) continue;
    if (!grams) {
      console.log(
        `  ${product.name}: no weight in its specs, set it in admin.`,
      );
      continue;
    }
    console.log(`  ${product.name}: weight ${grams} g`);
    if (apply)
      await prisma.productVariant.updateMany({
        where: { id: { in: missing.map((v) => v.id) } },
        data: { weightGrams: grams },
      });
  }
}

console.log(apply ? "Done." : "Nothing changed. Add --apply to save these.");
process.exit(problems && apply ? 1 : 0);
