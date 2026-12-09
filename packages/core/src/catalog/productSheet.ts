// Reads the client's product sheet (one CSV per sport, one column per
// product: "OnWei PDP - Pilates/Pickleball PDP.csv", 2026-12-09) into the
// product page fields. Pure, no database: the import (importProductSheet.ts)
// writes what this returns.

import type {
  FeatureChip,
  FeatureChipIcon,
  RatingBar,
} from "./productPageText";

export interface SheetProduct {
  name: string;
  slug: string;
  /** Rupees. */
  mrp: number;
  /** Rupees: the sheet's "Discounted Price". */
  discounted: number;
  subtitle: string;
  featureChips: FeatureChip[];
  warrantyText: string;
  preorderNote: string;
  ratings: RatingBar[];
  ratingNote: string;
  description: string;
  specs: { label: string; value: string }[];
  whoThisIsFor: string;
  careInstructions: string;
  shippingText: string;
  faqs: { question: string; answer: string }[];
  compareRows: { label: string; value: string }[];
  trustHeading: string;
  trustPoints: string[];
  taglines: string[];
}

/** Minimal CSV reader: quoted cells, doubled quotes, newlines in cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** A chip icon guessed from its words; staff can change it in admin. */
export function guessChipIcon(text: string): FeatureChipIcon {
  const x = text.toLowerCase();
  if (x.includes("sweat")) return "droplet";
  if (x.includes("curl") || x.includes("flat")) return "flat";
  if (x.includes("cushion")) return "cushion";
  if (x.includes("base") || x.includes("floor")) return "grip";
  if (x.includes("spin") || x.includes("grit")) return "zap";
  if (x.includes("carbon") || x.includes("face")) return "layers";
  if (x.includes("sweet") || x.includes("core") || x.includes("foam"))
    return "target";
  if (x.includes("handle") || x.includes("unibody")) return "shield";
  return "hand";
}

// Known slips in the client's sheet, fixed on the way in.
const NAME_FIXES: Record<string, string> = {
  "OnWei FlowSweat-heart": "OnWei Flow Sweat-heart",
};
const SEE_WHATS_COVERED = /\s*\(See what.*$/;

/**
 * Turns a sheet into products. Section rows (a label with every value
 * empty) group the rows under them; duplicate labels are told apart by
 * their section (e.g. Weight in specs and in the comparison table).
 */
export function readProductSheet(csv: string): SheetProduct[] {
  const rows = parseCsv(csv.replace(/^﻿/, ""));
  const header = rows[0] ?? [];
  const count = header.slice(1).filter((v) => v.trim()).length;
  const sections: Record<string, [string, string[]][]> = {};
  let section = "top";
  let lastLabel = "";
  for (const raw of rows) {
    const label = (raw[0] ?? "").trim();
    const values = Array.from({ length: count }, (_, i) =>
      (raw[i + 1] ?? "").trim(),
    );
    if (!label && values.every((v) => !v)) continue;
    if (label && values.every((v) => !v)) {
      section = label;
      continue;
    }
    // A row with no label continues the one above (a second tagline).
    (sections[section] ??= []).push([label || lastLabel, values]);
    if (label) lastLabel = label;
  }
  const rowsIn = (name: string) =>
    Object.entries(sections).find(([key]) =>
      key.toLowerCase().startsWith(name.toLowerCase()),
    )?.[1] ?? [];
  const get = (name: string, label: string, i: number) =>
    rowsIn(name).find(
      ([key]) => key.toLowerCase() === label.toLowerCase(),
    )?.[1][i] ?? "";
  const getTop = (prefix: string, i: number) =>
    (sections.top ?? []).find(([key]) =>
      key.toLowerCase().startsWith(prefix.toLowerCase()),
    )?.[1][i] ?? "";
  const rupees = (value: string) => Number(value.replace(/[^\d.]/g, "")) || 0;

  const products: SheetProduct[] = [];
  for (let i = 0; i < count; i++) {
    const rawName = getTop("Name", i);
    const name = NAME_FIXES[rawName] ?? rawName;
    if (!name) continue;
    const isMat = /mat/i.test(getTop("Title", i));
    const fixItem = (text: string) =>
      isMat ? text.replace(/Your paddle/g, "Your mat") : text;

    const who = rowsIn("Who it");
    const faqs = get("FAQs", "FAQs", i)
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => {
        const [question, ...answer] = block.split("\n");
        return {
          question: question!.trim(),
          answer: answer.join("\n").trim(),
        };
      })
      .filter((faq) => faq.question && faq.answer);

    products.push({
      name,
      slug: slugifyName(name),
      mrp: rupees(getTop("MRP", i)),
      discounted: rupees(getTop("Discounted", i)),
      subtitle: getTop("Title", i),
      featureChips: [1, 2, 3]
        .map((n) => getTop(`Feature chip ${n}`, i))
        .filter(Boolean)
        .map((title) => ({
          icon: guessChipIcon(title),
          title: title.slice(0, 40),
          text: "",
        })),
      warrantyText: getTop("Warranty line", i).replace(SEE_WHATS_COVERED, ""),
      preorderNote: fixItem(getTop("Pre-order", i)),
      ratings: rowsIn("Performance")
        .filter(([key]) => key !== "Rating note")
        .map(([key, values]) => ({
          label: key.replace(/^Slider:\s*/i, "").trim(),
          value: Math.max(0, Math.min(100, Math.round(Number(values[i])))),
        }))
        .filter((bar) => Number.isFinite(bar.value)),
      ratingNote: get("Performance", "Rating note", i),
      // "Grippy top -A woven" was meant as "Grippy top- A woven".
      description: get("Description", "Description", i).replace(
        / -([A-Z])/g,
        "- $1",
      ),
      specs: rowsIn("Material")
        .map(([label, values]) => ({
          label,
          value: values[i]!.replace(SEE_WHATS_COVERED, ""),
        }))
        .filter((spec) => spec.value),
      whoThisIsFor: [
        get("Who it", "Who it's for", i),
        ...who
          .filter(([key]) => key !== "Who it's for" && key)
          .map(([key, values]) => (values[i] ? `${key}: ${values[i]}` : "")),
      ]
        .filter(Boolean)
        .join("\n"),
      careInstructions: get("Care", "Care", i),
      shippingText: fixItem(
        get("Shipping", "Shipping and returns", i).replace(/^\s*•\s*/gm, ""),
      ),
      faqs,
      compareRows: rowsIn("Comparison")
        .filter(([label]) => label.trim().toLowerCase() !== "price")
        .map(([label, values]) => ({ label: label.trim(), value: values[i]! }))
        .filter((row) => row.value),
      trustHeading: get("Trust strip", "Trust strip heading", 0),
      trustPoints: (
        get("Trust strip", "Trust strip", i) ||
        get("Trust strip", "Trust strip", 0)
      )
        .split("·")
        .map((point) => point.trim())
        .filter(Boolean),
      taglines: rowsIn("For images")
        .filter(([key]) => key === "Tagline")
        .map(([, values]) => values[i]!)
        .filter(Boolean),
    });
  }
  return products;
}
