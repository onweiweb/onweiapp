"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminTextarea,
  Field,
  FormBar,
  useToast,
} from "../../_components/ui";
import { sendJson, type LayoutView, type TextSpotView } from "./_shared";

type Entry = { id: string; hidden: boolean };

/**
 * One tab of Site text: the words for each spot, grouped by section, and the
 * menus that belong to this tab. Save keeps changes as drafts; shoppers see
 * them only after Publish (top right).
 */
export function SiteTextForm({
  title,
  spots,
  layouts,
  canManage,
}: {
  title: string;
  spots: TextSpotView[];
  layouts: LayoutView[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const initial = {
    text: Object.fromEntries(
      spots.filter((s) => !s.locked).map((s) => [s.key, s.draft ?? s.live]),
    ) as Record<string, string>,
    layouts: Object.fromEntries(
      layouts.map((l) => [l.key, l.draft ?? l.live]),
    ) as Record<string, Entry[]>,
  };
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string | null>(null);
  const dirty = JSON.stringify(values) !== baseline;

  function setText(key: string, value: string) {
    setValues((v) => ({ ...v, text: { ...v.text, [key]: value } }));
  }

  function setLayout(key: string, entries: Entry[]) {
    setValues((v) => ({ ...v, layouts: { ...v.layouts, [key]: entries } }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors(null);
    // Only what changed since the page loaded.
    const before = JSON.parse(baseline) as typeof initial;
    const text = Object.fromEntries(
      Object.entries(values.text).filter(([k, v]) => before.text[k] !== v),
    );
    const changedLayouts = Object.fromEntries(
      Object.entries(values.layouts).filter(
        ([k, v]) => JSON.stringify(before.layouts[k]) !== JSON.stringify(v),
      ),
    );
    const result = await sendJson("/api/content/site-text", "PUT", {
      text,
      layouts: changedLayouts,
    });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.error ?? "That didn't save. Try again.");
      toast(result.error ?? "That didn't save. Try again.", "error");
      return;
    }
    setBaseline(JSON.stringify(values));
    toast(
      "Saved as a draft. Use Preview to check it, then Publish to put it live.",
      "success",
    );
    router.refresh();
  }

  const sections = [...new Set(spots.map((s) => s.section))];

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <FormBar
        standalone
        title={title}
        description="Saving keeps your changes as a draft. Shoppers see them only after you press Publish."
        dirty={dirty}
        saving={saving}
        canSave={canManage}
        saveLabel="Save draft"
      />
      {errors ? (
        <p className="rounded-[20px] border border-onwei-black/30 bg-onwei-white px-4 py-3 text-sm text-onwei-black">
          {errors}
        </p>
      ) : null}

      {layouts.map((layout) => (
        <LayoutCard
          key={layout.key}
          layout={layout}
          entries={values.layouts[layout.key] ?? layout.live}
          onChange={(entries) => setLayout(layout.key, entries)}
          canManage={canManage}
        />
      ))}

      {sections.map((section) => (
        <AdminCard key={section} className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-onwei-blue">{section}</h2>
          {spots
            .filter((s) => s.section === section)
            .map((spot) => (
              <SpotField
                key={spot.key}
                spot={spot}
                value={values.text[spot.key] ?? spot.live}
                onChange={(value) => setText(spot.key, value)}
                canManage={canManage}
              />
            ))}
        </AdminCard>
      ))}
    </form>
  );
}

function SpotField({
  spot,
  value,
  onChange,
  canManage,
}: {
  spot: TextSpotView;
  value: string;
  onChange: (value: string) => void;
  canManage: boolean;
}) {
  if (spot.locked) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-onwei-blue">
          {spot.label}
          <AdminBadge tone="pending">Fixed</AdminBadge>
        </span>
        <p className="whitespace-pre-line rounded-lg bg-onwei-beige/40 px-3 py-2 text-sm text-onwei-blue/80">
          {spot.original}
        </p>
        <span className="text-xs text-onwei-blue/70">{spot.locked}</span>
      </div>
    );
  }
  const over = value.trim().length > spot.maxLength;
  const changedFromOriginal = value !== spot.original;
  const notLive = spot.draft !== null || value !== (spot.draft ?? spot.live);
  return (
    <Field
      label={spot.label}
      hint={
        <span className="flex flex-col gap-1">
          {spot.help ? <span>{spot.help}</span> : null}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={over ? "font-semibold text-onwei-black" : ""}>
              {value.trim().length} / {spot.maxLength} characters
            </span>
            {changedFromOriginal ? (
              <>
                <span className="whitespace-pre-line">
                  Original: {spot.original}
                </span>
                {canManage ? (
                  <AdminButton
                    type="button"
                    variant="secondary"
                    className="!px-2.5 !py-0.5 text-xs"
                    onClick={(event) => {
                      event.preventDefault();
                      onChange(spot.original);
                    }}
                  >
                    Use the original
                  </AdminButton>
                ) : null}
              </>
            ) : null}
            {notLive ? (
              <AdminBadge tone="pending">Not live yet</AdminBadge>
            ) : null}
          </span>
        </span>
      }
    >
      {spot.multiline ? (
        <AdminTextarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={Math.min(10, Math.max(2, value.split("\n").length + 1))}
          disabled={!canManage}
        />
      ) : (
        <AdminInput
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={!canManage}
        />
      )}
    </Field>
  );
}

function LayoutCard({
  layout,
  entries,
  onChange,
  canManage,
}: {
  layout: LayoutView;
  entries: Entry[];
  onChange: (entries: Entry[]) => void;
  canManage: boolean;
}) {
  const items = new Map(layout.items.map((item) => [item.id, item]));
  const notLive =
    JSON.stringify(entries) !== JSON.stringify(layout.live) ||
    layout.draft !== null;

  function move(index: number, by: -1 | 1) {
    const next = [...entries];
    const [entry] = next.splice(index, 1);
    next.splice(index + by, 0, entry!);
    onChange(next);
  }

  return (
    <AdminCard className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-onwei-blue">
          {layout.label}
        </h2>
        {notLive ? <AdminBadge tone="pending">Not live yet</AdminBadge> : null}
      </div>
      {layout.help ? (
        <p className="text-sm text-onwei-blue/70">{layout.help}</p>
      ) : null}
      <p className="text-xs text-onwei-blue/70">
        Change the order with the arrows, untick a link to hide it. Rename links
        in the boxes further down.
      </p>
      <ol className="flex flex-col divide-y divide-onwei-blue/10">
        {entries.map((entry, index) => {
          const item = items.get(entry.id);
          if (!item) return null;
          return (
            <li
              key={entry.id}
              className="flex flex-wrap items-center gap-3 py-2.5"
            >
              <span className="w-6 text-right text-sm tabular-nums text-onwei-blue/60">
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span
                  className={`text-sm font-medium ${entry.hidden ? "text-onwei-blue/40 line-through" : ""}`}
                >
                  {item.label}
                </span>
                {item.href ? (
                  <span className="text-xs text-onwei-blue/60">
                    Goes to {item.href}
                  </span>
                ) : null}
              </span>
              {item.canHide ? (
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={!entry.hidden}
                    disabled={!canManage}
                    onChange={() =>
                      onChange(
                        entries.map((e) =>
                          e.id === entry.id ? { ...e, hidden: !e.hidden } : e,
                        ),
                      )
                    }
                  />
                  Show
                </label>
              ) : null}
              {canManage ? (
                <span className="flex gap-1">
                  <AdminButton
                    type="button"
                    variant="secondary"
                    className="!px-2.5"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={`Move ${item.label} up`}
                  >
                    ↑
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="secondary"
                    className="!px-2.5"
                    onClick={() => move(index, 1)}
                    disabled={index === entries.length - 1}
                    aria-label={`Move ${item.label} down`}
                  >
                    ↓
                  </AdminButton>
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </AdminCard>
  );
}
