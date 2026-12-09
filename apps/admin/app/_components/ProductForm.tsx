"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FEATURE_CHIP_ICONS,
  MAX_FEATURE_CHIPS,
  MAX_RATINGS,
  MAT_SPEC_LABELS,
  STANDARD_SPEC_LABELS,
  type FeatureChip,
} from "@onwei/core/product-page";
import {
  AdminButton,
  FormBar,
  AdminCard,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  Field,
  LinkButton,
  useToast,
} from "./ui";

function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft, hidden from the storefront" },
  { value: "ACTIVE", label: "Live, visible on the storefront" },
  { value: "ARCHIVED", label: "Discontinued, hidden from the storefront" },
] as const;

interface ProductSpecRow {
  label: string;
  value: string;
}

export function ProductForm({
  mode,
  productId,
  categories,
  initial,
}: {
  mode: "create" | "edit";
  productId?: string;
  categories: { id: string; name: string }[];
  initial?: {
    name: string;
    slug: string;
    categoryId: string;
    description: string;
    status: "DRAFT" | "ACTIVE" | "ARCHIVED";
    specs?: ProductSpecRow[];
    whoThisIsFor?: string;
    careInstructions?: string;
    subtitle?: string;
    featureChips?: FeatureChip[];
    warrantyText?: string;
    ratings?: { label: string; value: string }[];
    ratingNote?: string;
    countryOfOrigin?: string;
    preorderNote?: string;
    shippingText?: string;
    compareRows?: ProductSpecRow[];
    metaTitle?: string;
    metaDescription?: string;
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [categoryId, setCategoryId] = useState(
    initial?.categoryId ?? categories[0]?.id ?? "",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState(initial?.status ?? "DRAFT");
  const [specs, setSpecs] = useState<ProductSpecRow[]>(initial?.specs ?? []);
  const [whoThisIsFor, setWhoThisIsFor] = useState(initial?.whoThisIsFor ?? "");
  const [careInstructions, setCareInstructions] = useState(
    initial?.careInstructions ?? "",
  );
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  const [chips, setChips] = useState<FeatureChip[]>(() => {
    const saved = initial?.featureChips ?? [];
    return Array.from(
      { length: MAX_FEATURE_CHIPS },
      (_, i) => saved[i] ?? { icon: "layers", title: "", text: "" },
    );
  });
  const [warrantyText, setWarrantyText] = useState(initial?.warrantyText ?? "");
  const [ratings, setRatings] = useState(() => {
    const saved = initial?.ratings ?? [];
    return Array.from(
      { length: MAX_RATINGS },
      (_, i) => saved[i] ?? { label: "", value: "" },
    );
  });
  const [ratingNote, setRatingNote] = useState(initial?.ratingNote ?? "");
  const [countryOfOrigin, setCountryOfOrigin] = useState(
    initial?.countryOfOrigin ?? "",
  );
  const [preorderNote, setPreorderNote] = useState(initial?.preorderNote ?? "");
  const [shippingText, setShippingText] = useState(initial?.shippingText ?? "");
  const [compareRows, setCompareRows] = useState<ProductSpecRow[]>(
    initial?.compareRows ?? [],
  );
  const [metaTitle, setMetaTitle] = useState(initial?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(
    initial?.metaDescription ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const current = JSON.stringify([
    name,
    slug,
    categoryId,
    description,
    status,
    specs,
    whoThisIsFor,
    careInstructions,
    subtitle,
    chips,
    warrantyText,
    ratings,
    ratingNote,
    countryOfOrigin,
    preorderNote,
    shippingText,
    compareRows,
    metaTitle,
    metaDescription,
  ]);
  const [baseline, setBaseline] = useState(current);
  const dirty = mode === "create" || current !== baseline;

  function updateSpecRow(
    index: number,
    field: "label" | "value",
    value: string,
  ) {
    setSpecs((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateChip(index: number, patch: Partial<FeatureChip>) {
    setChips((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  /** Adds the standard rows that aren't there yet, in order. */
  function addStandardSpecs(labels: readonly string[]) {
    setSpecs((rows) => {
      const have = new Set(rows.map((r) => r.label.trim().toLowerCase()));
      const missing = labels
        .filter((label) => !have.has(label.toLowerCase()))
        .map((label) => ({ label, value: "" }));
      return [...rows, ...missing];
    });
  }

  function removeSpecRow(index: number) {
    setSpecs((rows) => rows.filter((_, i) => i !== index));
  }

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) setSlug(slugify(value));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const url =
      mode === "create" ? "/api/products" : `/api/products/${productId}`;
    const method = mode === "create" ? "POST" : "PATCH";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          categoryId,
          description,
          status,
          specs: specs.filter((row) => row.label.trim() && row.value.trim()),
          whoThisIsFor: whoThisIsFor.trim() || null,
          careInstructions: careInstructions.trim() || null,
          subtitle: subtitle.trim() || null,
          featureChips: chips.filter((c) => c.title.trim() || c.text.trim()),
          warrantyText: warrantyText.trim() || null,
          ratings: ratings
            .filter((r) => r.label.trim() || r.value.trim())
            .map((r) => ({
              label: r.label,
              value: r.value.trim() === "" ? null : Number(r.value),
            })),
          ratingNote: ratingNote.trim() || null,
          countryOfOrigin: countryOfOrigin.trim() || null,
          preorderNote: preorderNote.trim() || null,
          shippingText: shippingText.trim() || null,
          compareRows: compareRows.filter(
            (row) => row.label.trim() && row.value.trim(),
          ),
          metaTitle: metaTitle.trim() || null,
          metaDescription: metaDescription.trim() || null,
        }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        product?: { id: string };
      };

      if (!data.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      if (mode === "create" && data.product) {
        router.push(`/products/${data.product.id}?tab=photos`);
      } else {
        // Stay on the product so staff can keep working, Save turns off
        // again until the next change.
        setBaseline(current);
        setSubmitting(false);
        toast("Changes saved.");
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const canSave =
    !submitting &&
    categories.length > 0 &&
    Boolean(name.trim() && slug.trim() && categoryId) &&
    dirty;

  const sectionTitle = "font-display text-sm font-semibold uppercase";

  return (
    <form
      onSubmit={handleSubmit}
      className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]"
    >
      <FormBar
        className="xl:col-span-2"
        standalone
        title={mode === "create" ? "New product" : "Product details"}
        description={
          mode === "create"
            ? "Next you can add photos and variants."
            : "Name, description, price, publishing and search details."
        }
        dirty={canSave}
        saving={submitting}
        saveLabel={mode === "create" ? "Create product" : "Save changes"}
        actions={
          <LinkButton href="/products" variant="secondary">
            Cancel
          </LinkButton>
        }
      />
      {error ? (
        <p className="text-sm text-onwei-black xl:col-span-2">{error}</p>
      ) : null}
      <div className="flex min-w-0 flex-col gap-5">
        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Basics</p>
          <Field label="Name">
            <AdminInput
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              required
            />
          </Field>
          <Field
            label="Title line"
            hint="One short line under the name on the product page, e.g. Soft-game carbon paddle."
          >
            <AdminInput
              value={subtitle}
              onChange={(event) => setSubtitle(event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field
            label="Page address"
            hint={`Shoppers will see /product/${slug || "your-address"}`}
          >
            <AdminInput
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              required
              className="font-mono"
            />
          </Field>
          <Field
            label="Description"
            hint="Bullet points, one per line. Start a line with a short heading and a dash to bold it, e.g. Grippy top- A woven top that holds. Leave blank to hide it."
          >
            <AdminTextarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
            />
          </Field>
        </AdminCard>

        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Product page content</p>
          <p className="-mt-2 text-xs text-onwei-blue/70">
            Each section only shows on the product page when it has text.
          </p>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Feature chips</span>
            <p className="text-xs text-onwei-blue/70">
              Up to three, shown under the price with an icon. A bold line (e.g.
              No curl, lies flat) and, if you like, a small line under it. Leave
              a row empty to skip it.
            </p>
            {chips.map((chip, index) => (
              <div key={index} className="flex flex-wrap gap-2">
                <AdminSelect
                  value={chip.icon}
                  onChange={(event) =>
                    updateChip(index, {
                      icon: event.target.value as FeatureChip["icon"],
                    })
                  }
                  aria-label={`Chip ${index + 1} icon`}
                >
                  {FEATURE_CHIP_ICONS.map((icon) => (
                    <option key={icon.id} value={icon.id}>
                      {icon.label}
                    </option>
                  ))}
                </AdminSelect>
                <AdminInput
                  value={chip.title}
                  onChange={(event) =>
                    updateChip(index, { title: event.target.value })
                  }
                  placeholder="Bold line"
                  aria-label={`Chip ${index + 1} bold line`}
                  maxLength={40}
                  className="w-56"
                />
                <AdminInput
                  value={chip.text}
                  onChange={(event) =>
                    updateChip(index, { text: event.target.value })
                  }
                  placeholder="Small line"
                  aria-label={`Chip ${index + 1} small line`}
                  maxLength={40}
                  className="min-w-0 flex-1"
                />
              </div>
            ))}
          </div>

          <Field
            label="Country of origin"
            hint="Required by law for online shops. Shown under Material and specs, e.g. India."
          >
            <AdminInput
              value={countryOfOrigin}
              onChange={(event) => setCountryOfOrigin(event.target.value)}
              maxLength={60}
              className="max-w-xs"
            />
          </Field>

          <Field
            label="Warranty line"
            hint='Shown under the buttons with a "Read the warranty" link to the Warranty page. E.g. 1 year manufacturing warranty.'
          >
            <AdminInput
              value={warrantyText}
              onChange={(event) => setWarrantyText(event.target.value)}
              maxLength={200}
            />
          </Field>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Material and specs</span>
            {specs.length === 0 ? (
              <p className="text-xs text-onwei-blue/70">
                No specs yet, like Material or Weight.
              </p>
            ) : null}
            {specs.map((row, index) => (
              <div key={index} className="flex gap-2">
                <AdminInput
                  value={row.label}
                  onChange={(event) =>
                    updateSpecRow(index, "label", event.target.value)
                  }
                  placeholder="Label (e.g. Material)"
                  aria-label="Spec label"
                  className="min-w-0 flex-1"
                />
                <AdminInput
                  value={row.value}
                  onChange={(event) =>
                    updateSpecRow(index, "value", event.target.value)
                  }
                  placeholder="Value"
                  aria-label="Spec value"
                  className="min-w-0 flex-1"
                />
                <AdminButton
                  type="button"
                  variant="secondary"
                  onClick={() => removeSpecRow(index)}
                  className="!px-4"
                >
                  Remove
                </AdminButton>
              </div>
            ))}
            <AdminButton
              type="button"
              variant="secondary"
              className="w-fit !py-1 text-xs"
              onClick={() =>
                setSpecs((rows) => [...rows, { label: "", value: "" }])
              }
            >
              + Add a spec
            </AdminButton>
            <AdminButton
              type="button"
              variant="secondary"
              className="w-fit !py-1 text-xs"
              onClick={() => addStandardSpecs(STANDARD_SPEC_LABELS)}
            >
              + Add the standard paddle rows
            </AdminButton>
            <AdminButton
              type="button"
              variant="secondary"
              className="w-fit !py-1 text-xs"
              onClick={() => addStandardSpecs(MAT_SPEC_LABELS)}
            >
              + Add the standard mat rows
            </AdminButton>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Field
              label="Who it's for"
              hint="A short heading on its own line with the text under it, or Heading: text on one line (e.g. Looking for: Grip). Empty line between points."
            >
              <AdminTextarea
                value={whoThisIsFor}
                onChange={(event) => setWhoThisIsFor(event.target.value)}
                rows={8}
              />
            </Field>
            <Field
              label="Care"
              hint="Same as above, e.g. Storage: Dry fully, roll top side out."
            >
              <AdminTextarea
                value={careInstructions}
                onChange={(event) => setCareInstructions(event.target.value)}
                rows={8}
              />
            </Field>
          </div>
        </AdminCard>

        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Score bars</p>
          <p className="-mt-2 text-xs text-onwei-blue/70">
            Up to four bars under the buttons, each with a name and a score from
            0 to 100 (e.g. Surface grip 80). Leave them all empty to hide the
            section.
          </p>
          {ratings.map((row, index) => (
            <div key={index} className="flex gap-2 sm:max-w-md">
              <AdminInput
                value={row.label}
                onChange={(event) =>
                  setRatings((rows) =>
                    rows.map((r, i) =>
                      i === index ? { ...r, label: event.target.value } : r,
                    ),
                  )
                }
                placeholder="Name (e.g. Cushion)"
                aria-label={`Bar ${index + 1} name`}
                maxLength={30}
                className="min-w-0 flex-1"
              />
              <AdminInput
                type="number"
                min={0}
                max={100}
                value={row.value}
                onChange={(event) =>
                  setRatings((rows) =>
                    rows.map((r, i) =>
                      i === index ? { ...r, value: event.target.value } : r,
                    ),
                  )
                }
                placeholder="0 to 100"
                aria-label={`Bar ${index + 1} score`}
                className="w-28"
              />
            </div>
          ))}
          <Field
            label="Note under the bars"
            hint="Optional, e.g. Based on build and our pre-launch play-testing."
          >
            <AdminInput
              value={ratingNote}
              onChange={(event) => setRatingNote(event.target.value)}
              maxLength={200}
            />
          </Field>
        </AdminCard>

        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Pre-order and shipping</p>
          <Field
            label="Pre-order line"
            hint="Shown under the buttons while this product is on pre-order. Leave blank to use the standard line with the campaign's delivery date."
          >
            <AdminTextarea
              value={preorderNote}
              onChange={(event) => setPreorderNote(event.target.value)}
              rows={3}
              maxLength={400}
            />
          </Field>
          <Field
            label="Shipping and returns"
            hint="One point per line. Leave blank to use the standard shipping and returns text."
          >
            <AdminTextarea
              value={shippingText}
              onChange={(event) => setShippingText(event.target.value)}
              rows={4}
              maxLength={2000}
            />
          </Field>
        </AdminCard>

        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Comparison table</p>
          <p className="-mt-2 text-xs text-onwei-blue/70">
            The &quot;Find your wei&quot; table compares the products in this
            category that have rows here, using the same row names (e.g. Best
            for, Feel, Cushioning). Price is added for you. Leave empty to use
            the specs instead.
          </p>
          {compareRows.map((row, index) => (
            <div key={index} className="flex gap-2">
              <AdminInput
                value={row.label}
                onChange={(event) =>
                  setCompareRows((rows) =>
                    rows.map((r, i) =>
                      i === index ? { ...r, label: event.target.value } : r,
                    ),
                  )
                }
                placeholder="Row (e.g. Best for)"
                aria-label="Comparison row name"
                className="min-w-0 flex-1"
              />
              <AdminInput
                value={row.value}
                onChange={(event) =>
                  setCompareRows((rows) =>
                    rows.map((r, i) =>
                      i === index ? { ...r, value: event.target.value } : r,
                    ),
                  )
                }
                placeholder="This product's answer"
                aria-label="Comparison row value"
                className="min-w-0 flex-[2]"
              />
              <AdminButton
                type="button"
                variant="secondary"
                onClick={() =>
                  setCompareRows((rows) => rows.filter((_, i) => i !== index))
                }
                className="!px-4"
              >
                Remove
              </AdminButton>
            </div>
          ))}
          <AdminButton
            type="button"
            variant="secondary"
            className="w-fit !py-1 text-xs"
            onClick={() =>
              setCompareRows((rows) => [...rows, { label: "", value: "" }])
            }
          >
            + Add a row
          </AdminButton>
        </AdminCard>

        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Search listing</p>
          <p className="-mt-2 text-xs text-onwei-blue/70">
            How this product looks in Google. Leave blank and we build one from
            the name and description.
          </p>
          <Field label="Search result title">
            <AdminInput
              value={metaTitle}
              onChange={(event) => setMetaTitle(event.target.value)}
              placeholder={name ? `${name} | Onwei` : undefined}
            />
          </Field>
          <Field label="Search result description">
            <AdminTextarea
              value={metaDescription}
              onChange={(event) => setMetaDescription(event.target.value)}
              rows={3}
              placeholder="A sentence or two about the product."
            />
          </Field>
        </AdminCard>
      </div>

      <div className="flex flex-col gap-5">
        <AdminCard className="flex flex-col gap-4 !rounded-[20px]">
          <p className={sectionTitle}>Publishing</p>
          <Field label="Status">
            <AdminSelect
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as typeof status)
              }
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </AdminSelect>
          </Field>
          <Field label="Category">
            <AdminSelect
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              {categories.length === 0 ? (
                <option value="">Add a category first</option>
              ) : null}
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </AdminSelect>
          </Field>
        </AdminCard>
      </div>
    </form>
  );
}
