"use client";

import type { GupshupTemplateSummary } from "@onwei/core";
import {
  CAMPAIGN_BATCH_SIZE,
  CAMPAIGN_FILL_LABELS,
  CONTACT_GROUP_LABELS,
  CONTACT_GROUPS,
  ORDER_FILL_KINDS,
  checkCampaignFill,
  sampleCampaignParams,
  selectionLabel,
  type CampaignFillKind,
  type CampaignFillSlot,
  type ContactFilter,
  type ContactGroup,
  type ContactRow,
  type ContactSelection,
} from "@onwei/core/campaign-fill";
import { buttonLinkNeed, buttonValueFits } from "@onwei/core/whatsapp-values";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { IMAGE_PRESETS, UPLOAD_HELP, uploadImage } from "../_lib/imageUpload";
import {
  AdminBadge,
  AdminButton,
  AdminInput,
  AdminSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  Field,
  useConfirm,
  useToast,
} from "../_components/ui";
import {
  PhonePreview,
  TemplateList,
} from "../_components/WhatsAppTemplateParts";

/**
 * WhatsApp > New message (owner, 2026-12-11): one step at a time. Pick an
 * approved template, fill its blanks, tick the people (Insiders and
 * customers, one row per number), then check and send. Who may get what is
 * decided in core (contacts.ts): marketing only to people who agreed,
 * utility only to Insiders and buyers, STOP always left out.
 */

type Template = GupshupTemplateSummary & { suggestedFill: CampaignFillSlot[] };

type Plan = {
  matched: number;
  optedOut: number;
  noPermission: number;
  missingValue: number;
  alreadyGot: number;
  undeliverable: number;
  repeats: number;
  willGet: number;
  overLimit: boolean;
};

type Progress = {
  total: number;
  done: number;
  sent: number;
  failed: number;
  skipped: number;
  running: boolean;
  stopped: boolean;
};

/** Meta's lowest daily limit for a new WhatsApp number. */
const DAILY_LIMIT_HINT = 250;

const BODY_KINDS: CampaignFillKind[] = [
  "firstName",
  "fullName",
  "insiderCode",
  "addressLink",
  "orderNumber",
  "orderStatus",
  "orderItems",
  "orderTotal",
  "orderLink",
  "text",
];
const BUTTON_KINDS: CampaignFillKind[] = [
  "addressToken",
  "orderNumber",
  "insiderCode",
  "text",
];

const STEPS = [
  { n: 1, label: "Message" },
  { n: 2, label: "Blanks" },
  { n: 3, label: "People" },
  { n: 4, label: "Send" },
] as const;
type StepNo = (typeof STEPS)[number]["n"];

async function postJson<T>(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return ((await response?.json().catch(() => null)) ?? {
    ok: false,
  }) as { ok: boolean; error?: string } & Partial<T>;
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
}

const JOINED = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

// ---------- Layout pieces ----------

function StepBar({
  current,
  done,
  onGo,
  locked,
}: {
  current: StepNo;
  done: Record<StepNo, boolean>;
  onGo: (step: StepNo) => void;
  locked: boolean;
}) {
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label="Steps">
      {STEPS.map((step, index) => {
        // A step opens once every step before it is done.
        const reachable = STEPS.slice(0, index).every((s) => done[s.n]);
        const active = step.n === current;
        return (
          <li key={step.n} className="flex items-center gap-2">
            <button
              type="button"
              disabled={!reachable || locked}
              onClick={() => onGo(step.n)}
              aria-current={active ? "step" : undefined}
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? "bg-onwei-blue text-onwei-beige"
                  : "border border-onwei-blue/25 text-onwei-blue"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold ${
                  active
                    ? "bg-onwei-beige text-onwei-blue"
                    : done[step.n]
                      ? "bg-onwei-green text-onwei-blue"
                      : "bg-onwei-blue/10"
                }`}
                aria-hidden
              >
                {done[step.n] && !active ? "✓" : step.n}
              </span>
              {step.label}
            </button>
            {index < STEPS.length - 1 ? (
              <span aria-hidden className="text-onwei-blue/30">
                ›
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[30px] border border-onwei-beige bg-onwei-white p-5 sm:p-6">
      <header className="mb-4">
        <h3 className="text-base font-semibold text-onwei-blue">{title}</h3>
        {hint ? <p className="text-sm text-onwei-blue/70">{hint}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-[13px] transition ${
        active
          ? "bg-onwei-blue text-onwei-beige"
          : "border border-onwei-blue/25 text-onwei-blue hover:border-onwei-blue"
      }`}
    >
      {children}
    </button>
  );
}

function StepNav({
  onBack,
  onNext,
  nextLabel = "Next",
  nextDisabled,
  note,
}: {
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  note?: string | null;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-onwei-beige pt-4">
      {onBack ? (
        <AdminButton variant="secondary" onClick={onBack}>
          Back
        </AdminButton>
      ) : null}
      {onNext ? (
        <AdminButton onClick={onNext} disabled={nextDisabled}>
          {nextLabel}
        </AdminButton>
      ) : null}
      {note ? <span className="text-sm text-onwei-blue/70">{note}</span> : null}
    </div>
  );
}

// ---------- Step 2: fill ----------

function FillEditor({
  template,
  fill,
  onChange,
  imageUrl,
  onImage,
  disabled,
}: {
  template: Template;
  fill: CampaignFillSlot[];
  onChange: (fill: CampaignFillSlot[]) => void;
  imageUrl: string | null;
  onImage: (url: string | null) => void;
  disabled: boolean;
}) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const linkButton = template.buttons.find((b) => b.type === "URL");

  function setSlot(index: number, slot: CampaignFillSlot) {
    onChange(fill.map((s, i) => (i === index ? slot : s)));
  }

  async function upload(file: File) {
    setUploading(true);
    const result = await uploadImage(
      "/api/insiders/whatsapp/image",
      file,
      IMAGE_PRESETS.whatsapp,
    );
    setUploading(false);
    const url = result.ok ? result.data.url : null;
    if (typeof url !== "string") {
      toast(
        result.ok ? "The image didn't upload. Try again." : result.error,
        "error",
      );
      return;
    }
    onImage(url);
  }

  return (
    <div className="flex flex-col gap-4">
      {fill.length === 0 ? (
        <p className="text-sm text-onwei-blue/70">
          This message has no blanks. Everyone gets the same text.
        </p>
      ) : null}
      {fill.map((slot, index) => {
        const isButton = index >= template.bodyValues;
        // Only what fits the button's own link: an order button takes the
        // order number, the address form button the address code.
        const need = buttonLinkNeed(
          template.buttonLinks?.[index - template.bodyValues],
        );
        const kinds = isButton
          ? BUTTON_KINDS.filter((kind) => buttonValueFits(kind, need))
          : BODY_KINDS;
        return (
          <div
            key={index}
            className="grid gap-2 rounded-2xl bg-onwei-beige/50 p-3 sm:grid-cols-[9rem_1fr] sm:items-center"
          >
            <span className="text-sm font-medium text-onwei-blue">
              {isButton
                ? `End of the “${linkButton?.text ?? "button"}” link`
                : `Blank {{${index + 1}}}`}
            </span>
            <div className="flex flex-col gap-2">
              <AdminSelect
                value={slot.kind}
                disabled={disabled}
                onChange={(e) =>
                  setSlot(index, {
                    kind: e.target.value as CampaignFillKind,
                    ...(e.target.value === "text" ? { text: "" } : {}),
                  })
                }
                className="bg-onwei-white"
              >
                {kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {CAMPAIGN_FILL_LABELS[kind]}
                  </option>
                ))}
              </AdminSelect>
              {slot.kind === "text" ? (
                <AdminInput
                  value={slot.text ?? ""}
                  disabled={disabled}
                  maxLength={300}
                  placeholder="e.g. Saturday 23 Nov, 7 am"
                  onChange={(e) =>
                    setSlot(index, { kind: "text", text: e.target.value })
                  }
                  className="bg-onwei-white"
                />
              ) : null}
            </div>
          </div>
        );
      })}
      {isButtonHint(template) ? (
        <p className="text-xs text-onwei-blue/70">
          Button links: for a View or Track order button whose Gupshup link ends
          in /account/orders/{"{{1}}"}, pick &ldquo;Latest order: number&rdquo;.
          For the address form (https://www.onwei.in/insider/address?t={"{{1}}"}
          ), pick &ldquo;Address form link (end of the button link)&rdquo;.
        </p>
      ) : null}
      {fill.some((slot) =>
        (ORDER_FILL_KINDS as readonly string[]).includes(slot.kind),
      ) ? (
        <p className="rounded-2xl bg-onwei-beige/60 px-4 py-3 text-xs text-onwei-blue">
          Order values come from each person&apos;s latest paid order. People
          without an order are left out, and the count in the next step says how
          many. Tip: pick &ldquo;Has a pre-order&rdquo; or &ldquo;Bought
          something&rdquo; there.
        </p>
      ) : null}

      {template.header === "IMAGE" ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-onwei-beige/50 p-3">
          <span className="text-sm font-medium text-onwei-blue">
            Image at the top
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex cursor-pointer items-center rounded-[30px] border border-onwei-blue px-4 py-2 text-sm text-onwei-blue ${
                disabled || uploading ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {uploading
                ? "Uploading..."
                : imageUrl
                  ? "Change image"
                  : "Upload image"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                  e.target.value = "";
                }}
              />
            </label>
            {template.sampleImageUrl && imageUrl !== template.sampleImageUrl ? (
              <button
                type="button"
                className="text-sm text-onwei-blue underline"
                onClick={() => onImage(template.sampleImageUrl)}
              >
                Use the image from Gupshup
              </button>
            ) : null}
          </div>
          <span className="text-xs text-onwei-blue/70">
            JPEG or PNG. Wide images (about 1.9 to 1) look best. {UPLOAD_HELP}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function isButtonHint(template: Template) {
  return template.buttonValues > 0;
}

// ---------- Step 3: people ----------

type Selection =
  | { mode: "filter"; except: Set<string> }
  | { mode: "picked"; keys: Set<string> };

function PeopleStep({
  filter,
  onFilter,
  selection,
  onSelection,
}: {
  filter: ContactFilter;
  onFilter: (filter: ContactFilter) => void;
  selection: Selection;
  onSelection: (selection: Selection) => void;
}) {
  // The page number belongs to one filter: a new filter starts at page 1.
  const [paging, setPaging] = useState({ key: "", page: 1 });
  const [rows, setRows] = useState<ContactRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(filter.q ?? "");

  // Typing in the search box waits a moment before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      if ((filter.q ?? "") !== search.trim()) {
        onFilter({ ...filter, q: search.trim() || undefined });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [search, filter, onFilter]);

  const filterKey = JSON.stringify(filter);
  const page = paging.key === filterKey ? paging.page : 1;
  const setPage = (next: number) => setPaging({ key: filterKey, page: next });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const data = await postJson<{
        rows: ContactRow[];
        total: number;
        pageSize: number;
      }>("/api/insiders/whatsapp/contacts", {
        filter: JSON.parse(filterKey) as ContactFilter,
        page,
      });
      if (cancelled) return;
      setLoading(false);
      if (!data.ok) {
        setError(data.error ?? "Couldn't load the people. Try again.");
        return;
      }
      setError(null);
      setRows(data.rows ?? []);
      setTotal(data.total ?? 0);
      setPageSize(data.pageSize ?? 25);
    })();
    return () => {
      cancelled = true;
    };
  }, [filterKey, page]);

  const isTicked = (key: string) =>
    selection.mode === "filter"
      ? !selection.except.has(key)
      : selection.keys.has(key);

  function toggle(key: string) {
    if (selection.mode === "filter") {
      const except = new Set(selection.except);
      if (except.has(key)) except.delete(key);
      else except.add(key);
      onSelection({ mode: "filter", except });
    } else {
      const keys = new Set(selection.keys);
      if (keys.has(key)) keys.delete(key);
      else keys.add(key);
      onSelection({ mode: "picked", keys });
    }
  }

  const everyone = selection.mode === "filter";
  const selectedCount = everyone
    ? Math.max(0, total - selection.except.size)
    : selection.keys.size;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageKeys = (rows ?? []).map((r) => r.key);
  const pageAllTicked =
    pageKeys.length > 0 && pageKeys.every((key) => isTicked(key));

  function tickPage(on: boolean) {
    if (selection.mode === "filter") {
      const except = new Set(selection.except);
      for (const key of pageKeys) {
        if (on) except.delete(key);
        else except.add(key);
      }
      onSelection({ mode: "filter", except });
    } else {
      const keys = new Set(selection.keys);
      for (const key of pageKeys) {
        if (on) keys.add(key);
        else keys.delete(key);
      }
      onSelection({ mode: "picked", keys });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {CONTACT_GROUPS.map((id) => (
          <Pill
            key={id}
            active={filter.group === id}
            onClick={() => onFilter({ ...filter, group: id as ContactGroup })}
          >
            {CONTACT_GROUP_LABELS[id]}
          </Pill>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem]">
        <Field label="Search" hint="Name, phone number or Insider code.">
          <AdminInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Sakshi, 98765 or WEI6615"
          />
        </Field>
        <Field label="Joined from">
          <AdminInput
            type="date"
            value={filter.from ?? ""}
            onChange={(e) =>
              onFilter({ ...filter, from: e.target.value || undefined })
            }
          />
        </Field>
        <Field label="Joined to">
          <AdminInput
            type="date"
            value={filter.to ?? ""}
            onChange={(e) =>
              onFilter({ ...filter, to: e.target.value || undefined })
            }
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-onwei-beige/60 px-4 py-3 text-sm text-onwei-blue">
        <span className="font-semibold">
          {plural(selectedCount, "person", "people")} ticked
        </span>
        <span className="text-onwei-blue/60">
          {everyone
            ? `Everyone in this list (${total.toLocaleString("en-IN")})${
                selection.except.size
                  ? `, minus ${selection.except.size} unticked`
                  : ""
              }`
            : "Only the people you tick, from any list"}
        </span>
        <span className="ml-auto flex flex-wrap gap-2">
          {everyone ? null : (
            <AdminButton
              variant="secondary"
              disabled={total === 0}
              onClick={() => onSelection({ mode: "filter", except: new Set() })}
            >
              Tick everyone in this list ({total.toLocaleString("en-IN")})
            </AdminButton>
          )}
          <AdminButton
            variant="secondary"
            disabled={selectedCount === 0}
            onClick={() => onSelection({ mode: "picked", keys: new Set() })}
          >
            Untick all
          </AdminButton>
        </span>
      </div>

      {error ? <p className="text-sm text-onwei-black">{error}</p> : null}
      {rows === null ? (
        <div className="h-40 animate-pulse rounded-2xl bg-onwei-beige/70" />
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-onwei-blue/20 p-6 text-center text-sm text-onwei-blue/70">
          Nobody matches. Try another list or clear the search.
        </p>
      ) : (
        <div className={loading ? "opacity-60" : ""}>
          <AdminTable scroll>
            <AdminTableHead>
              <AdminTableHeaderCell>
                <input
                  type="checkbox"
                  aria-label="Tick everyone on this page"
                  checked={pageAllTicked}
                  onChange={(e) => tickPage(e.target.checked)}
                  className="h-4 w-4 accent-onwei-blue"
                />
              </AdminTableHeaderCell>
              <AdminTableHeaderCell>Name</AdminTableHeaderCell>
              <AdminTableHeaderCell>Phone</AdminTableHeaderCell>
              <AdminTableHeaderCell>Who</AdminTableHeaderCell>
              <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
              <AdminTableHeaderCell>Latest order</AdminTableHeaderCell>
              <AdminTableHeaderCell>Offers OK</AdminTableHeaderCell>
              <AdminTableHeaderCell>Joined</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {rows.map((row) => (
                <AdminTableRow key={row.key}>
                  <AdminTableCell>
                    <input
                      type="checkbox"
                      aria-label={`Tick ${row.name || row.phone}`}
                      checked={isTicked(row.key)}
                      onChange={() => toggle(row.key)}
                      className="h-4 w-4 accent-onwei-blue"
                    />
                  </AdminTableCell>
                  <AdminTableCell>
                    <span className="block">{row.name || "No name yet"}</span>
                    {row.insiderCode ? (
                      <span className="text-xs text-onwei-blue/60">
                        {row.insiderCode}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{row.phone}</AdminTableCell>
                  <AdminTableCell>
                    <span className="flex flex-wrap gap-1">
                      {row.insider ? (
                        <AdminBadge tone="active">Insider</AdminBadge>
                      ) : null}
                      {row.customer ? (
                        <AdminBadge tone="pending">Customer</AdminBadge>
                      ) : null}
                    </span>
                  </AdminTableCell>
                  <AdminTableCell>{row.orders || "-"}</AdminTableCell>
                  <AdminTableCell>{row.latestOrder ?? "-"}</AdminTableCell>
                  <AdminTableCell>
                    {row.marketingOk ? "Yes" : "No"}
                  </AdminTableCell>
                  <AdminTableCell>
                    {JOINED.format(new Date(row.joinedAt))}
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        </div>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm text-onwei-blue">
          <AdminButton
            variant="secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </AdminButton>
          <span>
            Page {page} of {pages}
          </span>
          <AdminButton
            variant="secondary"
            disabled={page >= pages || loading}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </AdminButton>
        </div>
      ) : null}
      <p className="text-xs text-onwei-blue/60">
        &ldquo;Offers OK&rdquo; means they agreed to marketing messages
        (Insiders, and customers who ticked WhatsApp offers at checkout).
        Marketing templates only go to them. Order-type (utility) templates go
        to Insiders and anyone who bought.
      </p>
    </div>
  );
}

function PlanSummary({
  plan,
  loading,
  category,
  allowRepeat,
  onAllowRepeat,
}: {
  plan: Plan | null;
  loading: boolean;
  category: string;
  allowRepeat: boolean;
  onAllowRepeat: (value: boolean) => void;
}) {
  if (!plan) {
    return loading ? (
      <div className="h-24 animate-pulse rounded-2xl bg-onwei-beige/70" />
    ) : null;
  }
  const people = (n: number) => plural(n, "person", "people");
  const one = (n: number, single: string, many: string) =>
    n === 1 ? single : many;
  const skips = [
    plan.optedOut > 0 && `${people(plan.optedOut)} replied STOP`,
    plan.noPermission > 0 &&
      (category === "MARKETING"
        ? `${people(plan.noPermission)} ${one(plan.noPermission, "hasn't", "haven't")} agreed to offers on WhatsApp`
        : `${people(plan.noPermission)} ${one(plan.noPermission, "isn't an Insider and hasn't", "aren't Insiders and haven't")} bought yet`),
    plan.missingValue > 0 &&
      `${people(plan.missingValue)} ${one(plan.missingValue, "doesn't", "don't")} have something a blank needs (an order, Insider code, address link or name)`,
    plan.alreadyGot > 0 &&
      `${people(plan.alreadyGot)} already got this template`,
    plan.undeliverable > 0 &&
      `${plural(plan.undeliverable, "number")} can't get WhatsApp (failed as not on WhatsApp in the last 90 days)`,
  ].filter(Boolean) as string[];
  const repeatCount = plan.alreadyGot + plan.repeats;

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl bg-onwei-beige/60 p-4 ${loading ? "opacity-60" : ""}`}
    >
      <p className="text-onwei-blue">
        <span className="font-grotesk text-3xl font-semibold">
          {plan.willGet.toLocaleString("en-IN")}
        </span>{" "}
        <span className="text-sm">
          will get it, out of {plural(plan.matched, "person", "people")} ticked
        </span>
      </p>
      {skips.length > 0 ? (
        <ul className="list-inside list-disc text-sm text-onwei-blue/80">
          {skips.map((line) => (
            <li key={line}>Left out: {line}</li>
          ))}
        </ul>
      ) : null}
      {repeatCount > 0 ? (
        <label className="flex items-start gap-2 text-sm text-onwei-blue">
          <input
            type="checkbox"
            checked={allowRepeat}
            onChange={(e) => onAllowRepeat(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-onwei-blue"
          />
          <span>
            Send again to the {plural(repeatCount, "person", "people")} who
            already got this template
          </span>
        </label>
      ) : null}
      {plan.overLimit ? (
        <p className="text-sm text-onwei-black">
          That&apos;s more than one send can take, so only the first 5,000
          (newest first) are included. Send the rest later with a date range.
        </p>
      ) : null}
      {plan.willGet > DAILY_LIMIT_HINT ? (
        <p className="text-sm text-onwei-blue/80">
          Heads up: WhatsApp limits how many different people a business can
          message a day (250 to 1,000 for a new number, more once Meta raises
          it). Anyone over today&apos;s limit shows as failed in the log.
        </p>
      ) : null}
    </div>
  );
}

// ---------- The whole sender ----------

function toSelection(
  selection: Selection,
  filter: ContactFilter,
): ContactSelection {
  return selection.mode === "filter"
    ? { mode: "filter", filter, except: [...selection.except] }
    : { mode: "picked", keys: [...selection.keys] };
}

export function WhatsAppSender({ canManage }: { canManage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [step, setStep] = useState<StepNo>(1);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  const [fill, setFill] = useState<CampaignFillSlot[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const [filter, setFilter] = useState<ContactFilter>({ group: "all" });
  const [selection, setSelection] = useState<Selection>({
    mode: "picked",
    keys: new Set(),
  });
  const [allowRepeat, setAllowRepeat] = useState(false);
  // The count belongs to one set of choices; a stale one is never shown.
  const [planned, setPlanned] = useState<{ key: string; plan: Plan | null }>({
    key: "",
    plan: null,
  });
  const [planning, setPlanning] = useState(false);

  const [testPhone, setTestPhone] = useState("");
  const [testing, setTesting] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const stopRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const response = await fetch("/api/insiders/whatsapp/templates").catch(
        () => null,
      );
      const data = (await response?.json().catch(() => null)) as {
        ok: boolean;
        error?: string;
        templates?: Template[];
      } | null;
      if (cancelled) return;
      if (!data?.ok) {
        setListError(
          data?.error ?? "Couldn't load the templates. Reload to try again.",
        );
        return;
      }
      setTemplates(data.templates ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // In "everyone in this list" mode a new filter starts with nobody unticked.
  function changeFilter(next: ContactFilter) {
    setFilter(next);
    if (selection.mode === "filter") {
      setSelection({ mode: "filter", except: new Set() });
    }
  }

  const chosen = useMemo(
    () => toSelection(selection, filter),
    [selection, filter],
  );
  const nobody = selection.mode === "picked" && selection.keys.size === 0;
  const planKey =
    template && !nobody
      ? JSON.stringify({
          selection: chosen,
          templateName: template.name,
          category: template.category,
          fill,
          allowRepeat,
        })
      : null;

  // Counts who will get it, a moment after anything changes.
  useEffect(() => {
    if (!planKey) return;
    const timer = setTimeout(async () => {
      setPlanning(true);
      const data = await postJson<Plan>(
        "/api/insiders/whatsapp/plan",
        JSON.parse(planKey),
      );
      setPlanning(false);
      setPlanned({
        key: planKey,
        plan: data.ok ? (data as unknown as Plan) : null,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [planKey]);
  const plan = planKey && planned.key === planKey ? planned.plan : null;

  // Warn before leaving while a send is running.
  const running = progress?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  function pickTemplate(next: Template) {
    if (running) return;
    setTemplate(next);
    setFill(next.suggestedFill);
    setImageUrl(next.header === "IMAGE" ? next.sampleImageUrl : null);
    setAllowRepeat(false);
  }

  const problem = template
    ? checkCampaignFill(template, fill, imageUrl)
    : "Pick a template first.";
  const willGet = plan?.willGet ?? 0;
  const done: Record<StepNo, boolean> = {
    1: Boolean(template),
    2: Boolean(template) && !problem,
    3: willGet > 0 && !planning,
    4: Boolean(progress && !progress.running),
  };
  const canSend = canManage && !problem && !running && !planning && willGet > 0;

  async function sendTest() {
    if (!template || problem) return;
    setTesting(true);
    const result = await postJson("/api/insiders/whatsapp/test", {
      templateId: template.id,
      fill,
      headerImageUrl: imageUrl,
      phone: testPhone,
    });
    setTesting(false);
    if (!result.ok) {
      toast(result.error ?? "The test didn't send. Try again.", "error");
      return;
    }
    toast("Test sent. Check the phone.", "success");
  }

  async function sendAll() {
    if (!template || !plan) return;
    const ok = await confirm({
      title: `Send “${template.name}” to ${plural(plan.willGet, "person", "people")}?`,
      message: `Each person gets their own name, code and link filled in. This can't be undone once it's sent. ${
        template.category === "MARKETING"
          ? "This is a marketing template, so WhatsApp charges the marketing rate."
          : ""
      }`,
      confirmLabel: "Send now",
    });
    if (!ok) return;

    const started = await postJson<{ id: string; keys: string[] }>(
      "/api/insiders/whatsapp/campaigns",
      {
        templateId: template.id,
        fill,
        headerImageUrl: imageUrl,
        selection: chosen,
        allowRepeat,
      },
    );
    if (!started.ok || !started.id || !started.keys) {
      toast(started.error ?? "The send didn't start. Try again.", "error");
      return;
    }

    const keys = started.keys;
    stopRef.current = false;
    const tally: Progress = {
      total: keys.length,
      done: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      running: true,
      stopped: false,
    };
    setProgress({ ...tally });
    for (let i = 0; i < keys.length; i += CAMPAIGN_BATCH_SIZE) {
      if (stopRef.current) {
        tally.stopped = true;
        break;
      }
      const batch = keys.slice(i, i + CAMPAIGN_BATCH_SIZE);
      const result = await postJson<{
        sent: number;
        failed: number;
        skipped: number;
      }>(`/api/insiders/whatsapp/campaigns/${started.id}/send`, {
        keys: batch,
      });
      if (result.ok) {
        tally.sent += result.sent ?? 0;
        tally.failed += result.failed ?? 0;
        tally.skipped += result.skipped ?? 0;
      } else {
        tally.failed += batch.length;
      }
      tally.done += batch.length;
      setProgress({ ...tally });
    }
    tally.running = false;
    setProgress({ ...tally });
    toast(
      `${tally.stopped ? "Stopped. " : ""}Sent ${tally.sent}${
        tally.failed ? `, ${tally.failed} didn't go out` : ""
      }${tally.skipped ? `, ${tally.skipped} skipped` : ""}.`,
      tally.failed ? "error" : "success",
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <StepBar current={step} done={done} onGo={setStep} locked={running} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {step === 1 ? (
            <Panel
              title="Pick a message"
              hint="Approved utility and marketing templates from Gupshup."
            >
              <TemplateList
                templates={templates}
                error={listError}
                emptyText="No approved utility or marketing templates yet. Once Gupshup approves one, it shows up here."
                chosenId={template?.id ?? null}
                onPick={pickTemplate}
                disabled={running}
              />
              <StepNav
                onNext={() => setStep(2)}
                nextDisabled={!template}
                note={template ? null : "Pick one to go on."}
              />
            </Panel>
          ) : null}

          {step === 2 && template ? (
            <Panel
              title="Fill in the blanks"
              hint="Choose what goes in each blank. Each person gets their own name, code and link."
            >
              <FillEditor
                template={template}
                fill={fill}
                onChange={setFill}
                imageUrl={imageUrl}
                onImage={setImageUrl}
                disabled={running}
              />
              <StepNav
                onBack={() => setStep(1)}
                onNext={() => setStep(3)}
                nextDisabled={Boolean(problem)}
                note={problem}
              />
            </Panel>
          ) : null}

          {step === 3 && template ? (
            <Panel
              title="Choose people"
              hint="Pick a list, then tick people one by one or tick everyone in it. People who replied STOP are always left out."
            >
              <div className="flex flex-col gap-4">
                <PeopleStep
                  filter={filter}
                  onFilter={changeFilter}
                  selection={selection}
                  onSelection={setSelection}
                />
                {nobody ? null : (
                  <PlanSummary
                    plan={plan}
                    loading={planning}
                    category={template.category}
                    allowRepeat={allowRepeat}
                    onAllowRepeat={setAllowRepeat}
                  />
                )}
              </div>
              <StepNav
                onBack={() => setStep(2)}
                onNext={() => setStep(4)}
                nextDisabled={!done[3]}
                note={
                  nobody
                    ? "Tick at least one person."
                    : planning || !plan
                      ? "Counting..."
                      : willGet === 0
                        ? "Nobody ticked can get this message."
                        : null
                }
              />
            </Panel>
          ) : null}

          {step === 4 && template ? (
            <Panel title="Check and send">
              <div className="flex flex-col gap-5">
                <dl className="grid gap-3 rounded-2xl bg-onwei-beige/60 p-4 text-sm text-onwei-blue sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-onwei-blue/60">Message</dt>
                    <dd className="font-medium">{template.name}</dd>
                    <dd className="text-xs">
                      {template.category === "MARKETING"
                        ? "Marketing (offers and news)"
                        : "Utility (about their order or membership)"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-onwei-blue/60">People</dt>
                    <dd className="font-medium">{selectionLabel(chosen)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-onwei-blue/60">Will get it</dt>
                    <dd className="font-grotesk text-2xl font-semibold">
                      {willGet.toLocaleString("en-IN")}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Field
                    label="Send a test to"
                    hint="Uses the sample values from the preview (Priya, WEI4821)."
                    className="sm:flex-1"
                  >
                    <AdminInput
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="e.g. 98765 43210"
                      inputMode="tel"
                    />
                  </Field>
                  <AdminButton
                    variant="secondary"
                    onClick={sendTest}
                    disabled={
                      !canManage ||
                      testing ||
                      Boolean(problem) ||
                      !testPhone.trim()
                    }
                    className="sm:mb-6"
                  >
                    {testing ? "Sending..." : "Send test"}
                  </AdminButton>
                </div>

                {progress ? (
                  <div className="flex flex-col gap-2 rounded-2xl bg-onwei-beige/60 p-4">
                    <div className="flex items-center justify-between text-sm text-onwei-blue">
                      <span>
                        {progress.running
                          ? `Sending ${progress.done} of ${progress.total}...`
                          : progress.stopped
                            ? `Stopped after ${progress.done} of ${progress.total}`
                            : `Done: ${progress.total} processed`}
                      </span>
                      <span className="text-onwei-blue/70">
                        {progress.sent} sent
                        {progress.failed ? ` · ${progress.failed} failed` : ""}
                        {progress.skipped
                          ? ` · ${progress.skipped} skipped`
                          : ""}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-onwei-white">
                      <div
                        className="h-full rounded-full bg-onwei-blue transition-all"
                        style={{
                          width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    {progress.running ? (
                      <p className="text-xs text-onwei-blue/70">
                        Keep this page open until it finishes.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  {running ? (
                    <AdminButton
                      variant="danger"
                      onClick={() => {
                        stopRef.current = true;
                      }}
                    >
                      Stop
                    </AdminButton>
                  ) : (
                    <>
                      <AdminButton
                        variant="secondary"
                        onClick={() => setStep(3)}
                      >
                        Back
                      </AdminButton>
                      <AdminButton onClick={sendAll} disabled={!canSend}>
                        {willGet > 0
                          ? `Send to ${plural(willGet, "person", "people")}`
                          : "Send"}
                      </AdminButton>
                    </>
                  )}
                  {!canManage ? (
                    <span className="text-sm text-onwei-blue/70">
                      Ask someone who can manage Insiders to send this.
                    </span>
                  ) : null}
                </div>
              </div>
            </Panel>
          ) : null}
        </div>

        <aside className="xl:sticky xl:top-6 xl:self-start">
          <p className="mb-3 text-center text-xs uppercase tracking-wide text-onwei-blue/60">
            Preview with sample values
          </p>
          <PhonePreview
            template={template}
            values={sampleCampaignParams(fill)}
            imageUrl={imageUrl}
          />
        </aside>
      </div>
    </div>
  );
}
