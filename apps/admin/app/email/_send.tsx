"use client";

import {
  EMAIL_AI_PROMPT,
  EMAIL_GROUP_LABELS,
  EMAIL_GROUPS,
  EMAIL_KIND_LABELS,
  EMAIL_MERGE_FIELDS,
  EMAIL_SAMPLE_VALUES,
  EMAIL_SEND_BATCH,
  emailSelectionLabel,
  type EmailContactFilter,
  type EmailContactRow,
  type EmailGroup,
  type EmailHtmlCheck,
  type EmailKind,
  type EmailPlanCounts,
  type EmailSelection,
} from "@onwei/core/email-shared";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { IMAGE_PRESETS, uploadImage } from "../_lib/imageUpload";
import {
  AdminBadge,
  AdminButton,
  AdminInput,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  AdminTextarea,
  Field,
  useConfirm,
  useToast,
} from "../_components/ui";

/**
 * Email > New email (owner, 2026-12-14): staff upload an email designed
 * elsewhere (HTML plus its images), pick people, check and send. The server
 * cleans and checks the HTML (core email/campaignHtml.ts) and decides who
 * may get it (core email/contacts.ts). Work in progress is kept in this
 * browser, so a reload doesn't lose the upload.
 */

type Progress = {
  total: number;
  done: number;
  sent: number;
  failed: number;
  skipped: number;
  running: boolean;
  stopped: boolean;
};

type Picked =
  | { mode: "filter"; except: Set<string> }
  | { mode: "picked"; keys: Set<string> };

const STEPS = [
  { n: 1, label: "Email" },
  { n: 2, label: "People" },
  { n: 3, label: "Check and send" },
] as const;
type StepNo = (typeof STEPS)[number]["n"];

const DRAFT_KEY = "onwei-admin-email-draft";

type Draft = {
  subject: string;
  preheader: string;
  kind: EmailKind;
  rawHtml: string;
  fileName: string;
  images: Record<string, string>;
};

const EMPTY_DRAFT: Draft = {
  subject: "",
  preheader: "",
  kind: "MARKETING",
  rawHtml: "",
  fileName: "",
  images: {},
};

function readDraft(): Draft {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return EMPTY_DRAFT;
    return { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    return EMPTY_DRAFT;
  }
}

function writeDraft(draft: Draft | null) {
  try {
    if (draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private windows can refuse storage; the page still works.
  }
}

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

/** Sample values in the preview (the server fills real ones per person). */
function withSamples(html: string): string {
  return html.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (match, name: string) =>
      name in EMAIL_SAMPLE_VALUES
        ? EMAIL_SAMPLE_VALUES[name as keyof typeof EMAIL_SAMPLE_VALUES]
        : match,
  );
}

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
  nextDisabled,
  note,
}: {
  onBack?: () => void;
  onNext?: () => void;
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
          Next
        </AdminButton>
      ) : null}
      {note ? <span className="text-sm text-onwei-blue/70">{note}</span> : null}
    </div>
  );
}

// ---------- Step 1: the email ----------

function AiPromptBox() {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(EMAIL_AI_PROMPT);
      toast(
        "Prompt copied. Paste it into the AI chat, then your HTML.",
        "success",
      );
    } catch {
      toast(
        "Couldn't copy. Allow clipboard access in the browser and try again.",
        "error",
      );
    }
  }
  return (
    <details className="rounded-2xl bg-onwei-beige/60 p-4 text-sm text-onwei-blue">
      <summary className="cursor-pointer font-semibold">
        Getting your email ready (blanks and an AI prompt)
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p>
          Type these blanks anywhere in the email or subject. Each person gets
          their own value when it&apos;s sent.
        </p>
        <ul className="flex flex-col gap-1.5">
          {EMAIL_MERGE_FIELDS.map((f) => (
            <li key={f.field}>
              <code className="rounded bg-onwei-white px-1.5 py-0.5 text-[13px]">
                {`{{${f.field}}}`}
              </code>{" "}
              <span className="font-medium">{f.label}.</span>{" "}
              <span className="text-onwei-blue/75">{f.help}</span>
            </li>
          ))}
        </ul>
        <p>
          Easiest way: copy this prompt into ChatGPT, Claude or Gemini, paste
          your HTML under it, and upload what it gives back. It adds the blanks
          and fixes anything that won&apos;t work in Gmail or Outlook, without
          changing your design.
        </p>
        <div className="flex flex-wrap gap-2">
          <AdminButton type="button" onClick={copy}>
            Copy AI prompt
          </AdminButton>
        </div>
        <details>
          <summary className="cursor-pointer text-xs text-onwei-blue/70">
            Show the prompt
          </summary>
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-onwei-white p-3 text-xs">
            {EMAIL_AI_PROMPT}
          </pre>
        </details>
        <p className="text-xs text-onwei-blue/70">
          Images: JPG, PNG or GIF, about 1200px wide, under 1MB each. No SVG.
          Always send yourself a test and open it on a phone before sending to
          everyone.
        </p>
      </div>
    </details>
  );
}

function CheckList({ check }: { check: EmailHtmlCheck }) {
  const groups = [
    { title: "Fix before sending", items: check.problems, strong: true },
    { title: "Worth a look", items: check.warnings, strong: false },
    { title: "Good to know", items: check.notes, strong: false },
  ].filter((g) => g.items.length);
  if (groups.length === 0) {
    return (
      <p className="rounded-2xl bg-onwei-green/40 px-4 py-3 text-sm text-onwei-blue">
        All checks passed ({check.sizeKb}KB).
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-onwei-beige/60 p-4 text-sm text-onwei-blue">
      {groups.map((g) => (
        <div key={g.title}>
          <p
            className={
              g.strong ? "font-semibold text-onwei-black" : "font-semibold"
            }
          >
            {g.title}
          </p>
          <ul className="mt-1 list-inside list-disc">
            {g.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-xs text-onwei-blue/60">Size: {check.sizeKb}KB</p>
    </div>
  );
}

function ImagesField({
  images,
  onAdd,
  onRemove,
  disabled,
}: {
  images: Record<string, string>;
  onAdd: (name: string, url: string) => void;
  onRemove: (name: string) => void;
  disabled: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(0);

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    setBusy((n) => n + list.length);
    await Promise.all(
      list.map(async (file) => {
        const result = await uploadImage(
          "/api/email/image",
          file,
          IMAGE_PRESETS.email,
        );
        setBusy((n) => n - 1);
        if (!result.ok) {
          toast(`${file.name}: ${result.error}`, "error");
          return;
        }
        // Keyed by the original name, which is what the HTML refers to.
        onAdd(file.name, String(result.data.url));
      }),
    );
  }

  const names = Object.keys(images).sort();
  return (
    <div className="flex flex-col gap-2">
      <Field
        label="Images"
        hint="Pick every image the email uses (you can pick several at once). They're matched to the HTML by file name, so keep the names the same."
      >
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/gif"
          disabled={disabled}
          onChange={(e) => {
            void pick(e.target.files);
            e.target.value = "";
          }}
          className="text-sm text-onwei-blue file:mr-3 file:rounded-full file:border-0 file:bg-onwei-blue file:px-3 file:py-1.5 file:text-onwei-beige"
        />
      </Field>
      {busy > 0 ? (
        <p className="text-xs text-onwei-blue/70">Uploading {busy}...</p>
      ) : null}
      {names.length ? (
        <ul className="flex flex-wrap gap-2">
          {names.map((name) => (
            <li
              key={name}
              className="flex items-center gap-2 rounded-full border border-onwei-blue/20 py-1 pl-1 pr-3 text-xs text-onwei-blue"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={images[name]}
                alt=""
                className="h-6 w-6 rounded-full object-cover"
              />
              {name}
              <button
                type="button"
                onClick={() => onRemove(name)}
                disabled={disabled}
                aria-label={`Remove ${name}`}
                className="text-onwei-blue/60 hover:text-onwei-blue"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------- Step 2: people ----------

function PeopleStep({
  filter,
  onFilter,
  picked,
  onPicked,
}: {
  filter: EmailContactFilter;
  onFilter: (filter: EmailContactFilter) => void;
  picked: Picked;
  onPicked: (picked: Picked) => void;
}) {
  const [paging, setPaging] = useState({ key: "", page: 1 });
  const [rows, setRows] = useState<EmailContactRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(filter.q ?? "");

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
        rows: EmailContactRow[];
        total: number;
        pageSize: number;
      }>("/api/email/contacts", {
        filter: JSON.parse(filterKey) as EmailContactFilter,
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
    picked.mode === "filter" ? !picked.except.has(key) : picked.keys.has(key);

  function setTicked(keys: string[], on: boolean) {
    if (picked.mode === "filter") {
      const except = new Set(picked.except);
      for (const key of keys) {
        if (on) except.delete(key);
        else except.add(key);
      }
      onPicked({ mode: "filter", except });
    } else {
      const next = new Set(picked.keys);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      onPicked({ mode: "picked", keys: next });
    }
  }

  const everyone = picked.mode === "filter";
  const selectedCount = everyone
    ? Math.max(0, total - picked.except.size)
    : picked.keys.size;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageKeys = (rows ?? []).map((r) => r.key);
  const pageAllTicked =
    pageKeys.length > 0 && pageKeys.every((key) => isTicked(key));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {EMAIL_GROUPS.map((id) => (
          <Pill
            key={id}
            active={filter.group === id}
            onClick={() => onFilter({ ...filter, group: id as EmailGroup })}
          >
            {EMAIL_GROUP_LABELS[id]}
          </Pill>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem]">
        <Field label="Search" hint="Name, email address or Insider code.">
          <AdminInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Sakshi, gmail.com or WEI6615"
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
                picked.except.size
                  ? `, minus ${picked.except.size} unticked`
                  : ""
              }`
            : "Only the people you tick, from any list"}
        </span>
        <span className="ml-auto flex flex-wrap gap-2">
          {everyone ? null : (
            <AdminButton
              variant="secondary"
              disabled={total === 0}
              onClick={() => onPicked({ mode: "filter", except: new Set() })}
            >
              Tick everyone in this list ({total.toLocaleString("en-IN")})
            </AdminButton>
          )}
          <AdminButton
            variant="secondary"
            disabled={selectedCount === 0}
            onClick={() => onPicked({ mode: "picked", keys: new Set() })}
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
                  onChange={(e) => setTicked(pageKeys, e.target.checked)}
                  className="h-4 w-4 accent-onwei-blue"
                />
              </AdminTableHeaderCell>
              <AdminTableHeaderCell>Name</AdminTableHeaderCell>
              <AdminTableHeaderCell>Email</AdminTableHeaderCell>
              <AdminTableHeaderCell>Who</AdminTableHeaderCell>
              <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
              <AdminTableHeaderCell>Offers OK</AdminTableHeaderCell>
              <AdminTableHeaderCell>Joined</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {rows.map((row) => (
                <AdminTableRow key={row.key}>
                  <AdminTableCell>
                    <input
                      type="checkbox"
                      aria-label={`Tick ${row.name || row.email}`}
                      checked={isTicked(row.key)}
                      onChange={(e) => setTicked([row.key], e.target.checked)}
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
                  <AdminTableCell>{row.email}</AdminTableCell>
                  <AdminTableCell>
                    <span className="flex flex-wrap gap-1">
                      {row.insider ? (
                        <AdminBadge tone="active">Insider</AdminBadge>
                      ) : null}
                      {row.customer ? (
                        <AdminBadge tone="pending">Customer</AdminBadge>
                      ) : null}
                      {row.subscriber ? (
                        <AdminBadge tone="pending">Newsletter</AdminBadge>
                      ) : null}
                    </span>
                  </AdminTableCell>
                  <AdminTableCell>{row.orders || "-"}</AdminTableCell>
                  <AdminTableCell>{row.offersOk ? "Yes" : "No"}</AdminTableCell>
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
        &ldquo;Offers OK&rdquo; means they agreed to offers by email and
        haven&apos;t unsubscribed (Insiders and newsletter subscribers). Offers
        emails only go to them. Order and membership emails go to Insiders and
        anyone who bought.
      </p>
    </div>
  );
}

function PlanSummary({
  plan,
  loading,
  kind,
}: {
  plan: EmailPlanCounts | null;
  loading: boolean;
  kind: EmailKind;
}) {
  if (!plan) {
    return loading ? (
      <div className="h-24 animate-pulse rounded-2xl bg-onwei-beige/70" />
    ) : null;
  }
  const people = (n: number) => plural(n, "person", "people");
  const skips = [
    plan.unsubscribed > 0 && `${people(plan.unsubscribed)} unsubscribed`,
    plan.noPermission > 0 &&
      (kind === "MARKETING"
        ? `${people(plan.noPermission)} haven't agreed to offers by email (customers who aren't Insiders or subscribers)`
        : `${people(plan.noPermission)} aren't Insiders and haven't bought`),
    plan.missingValue > 0 &&
      `${people(plan.missingValue)} don't have an Insider code, which the email uses`,
  ].filter(Boolean) as string[];
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl bg-onwei-beige/60 p-4 ${loading ? "opacity-60" : ""}`}
    >
      <p className="text-onwei-blue">
        <span className="font-grotesk text-3xl font-semibold">
          {plan.willGet.toLocaleString("en-IN")}
        </span>{" "}
        <span className="text-sm">
          will get it, out of {people(plan.matched)} ticked
        </span>
      </p>
      {skips.length ? (
        <ul className="list-inside list-disc text-sm text-onwei-blue/80">
          {skips.map((line) => (
            <li key={line}>Left out: {line}</li>
          ))}
        </ul>
      ) : null}
      {plan.overLimit ? (
        <p className="text-sm text-onwei-black">
          That&apos;s more than one send can take, so only the first 10,000
          (newest first) are included. Send the rest later with a date range.
        </p>
      ) : null}
    </div>
  );
}

// ---------- Preview ----------

function Preview({
  html,
  subject,
  preheader,
}: {
  html: string | null;
  subject: string;
  preheader: string;
}) {
  const [width, setWidth] = useState<"computer" | "phone">("computer");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wide text-onwei-blue/60">
          Preview with sample values
        </p>
        <div className="flex gap-1">
          <Pill
            active={width === "computer"}
            onClick={() => setWidth("computer")}
          >
            Computer
          </Pill>
          <Pill active={width === "phone"} onClick={() => setWidth("phone")}>
            Phone
          </Pill>
        </div>
      </div>
      <div className="rounded-2xl border border-onwei-beige bg-onwei-white p-3 text-sm text-onwei-blue">
        <p className="font-semibold">
          {withSamples(subject) || "No subject yet"}
        </p>
        <p className="text-xs text-onwei-blue/60">
          {preheader || "No preview line"}
        </p>
      </div>
      {html ? (
        <div className="flex justify-center overflow-hidden rounded-2xl border border-onwei-beige bg-[#f3f3f3]">
          <iframe
            title="Email preview"
            // No scripts, forms or navigation: a plain picture of the email.
            sandbox=""
            srcDoc={withSamples(html)}
            className="h-[70vh] bg-white"
            style={{ width: width === "phone" ? 375 : "100%" }}
          />
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-onwei-blue/20 p-6 text-center text-sm text-onwei-blue/70">
          Upload the email to see it here.
        </p>
      )}
    </div>
  );
}

// ---------- The whole sender ----------

export function EmailSender({
  canManage,
  staffEmail,
}: {
  canManage: boolean;
  staffEmail: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [step, setStep] = useState<StepNo>(1);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [loaded, setLoaded] = useState(false);
  const [prepared, setPrepared] = useState<{
    key: string;
    html: string;
    check: EmailHtmlCheck;
  } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pasting, setPasting] = useState(false);

  const [filter, setFilter] = useState<EmailContactFilter>({ group: "all" });
  const [picked, setPicked] = useState<Picked>({
    mode: "picked",
    keys: new Set(),
  });
  const [planned, setPlanned] = useState<{
    key: string;
    plan: EmailPlanCounts | null;
  }>({ key: "", plan: null });
  const [planning, setPlanning] = useState(false);

  const [testTo, setTestTo] = useState(staffEmail);
  const [testing, setTesting] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const stopRef = useRef(false);

  // The upload in progress survives a reload (this browser only).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount, storage isn't there on the server
    setDraft(readDraft());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) writeDraft(draft);
  }, [draft, loaded]);

  const update = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));

  // Cleans and checks the email on the server a moment after it changes.
  const prepareKey = draft.rawHtml
    ? JSON.stringify({
        html: draft.rawHtml,
        images: draft.images,
        kind: draft.kind,
        subject: draft.subject,
      })
    : null;
  useEffect(() => {
    if (!prepareKey) return;
    const timer = setTimeout(async () => {
      setPreparing(true);
      const data = await postJson<{ html: string; check: EmailHtmlCheck }>(
        "/api/email/prepare",
        JSON.parse(prepareKey),
      );
      setPreparing(false);
      if (!data.ok || !data.html || !data.check) {
        toast(data.error ?? "Couldn't check the email. Try again.", "error");
        return;
      }
      setPrepared({ key: prepareKey, html: data.html, check: data.check });
    }, 400);
    return () => clearTimeout(timer);
  }, [prepareKey, toast]);
  const ready = prepared && prepared.key === prepareKey ? prepared : null;

  function changeFilter(next: EmailContactFilter) {
    setFilter(next);
    if (picked.mode === "filter")
      setPicked({ mode: "filter", except: new Set() });
  }

  const selection: EmailSelection = useMemo(
    () =>
      picked.mode === "filter"
        ? { mode: "filter", filter, except: [...picked.except] }
        : { mode: "picked", keys: [...picked.keys] },
    [picked, filter],
  );
  const nobody = picked.mode === "picked" && picked.keys.size === 0;
  const planKey =
    ready && !nobody
      ? JSON.stringify({
          selection,
          kind: draft.kind,
          html: ready.html,
          subject: draft.subject,
        })
      : null;
  useEffect(() => {
    if (!planKey) return;
    const timer = setTimeout(async () => {
      setPlanning(true);
      const data = await postJson<EmailPlanCounts>(
        "/api/email/plan",
        JSON.parse(planKey),
      );
      setPlanning(false);
      setPlanned({
        key: planKey,
        plan: data.ok ? (data as unknown as EmailPlanCounts) : null,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [planKey]);
  const plan = planKey && planned.key === planKey ? planned.plan : null;

  const running = progress?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const emailProblem = !draft.subject.trim()
    ? "Add a subject line."
    : !draft.rawHtml
      ? "Upload the email's HTML file."
      : !ready
        ? "Checking the email..."
        : (ready.check.problems[0] ?? null);
  const willGet = plan?.willGet ?? 0;
  const done: Record<StepNo, boolean> = {
    1: !emailProblem,
    2: !emailProblem && willGet > 0 && !planning,
    3: Boolean(progress && !progress.running),
  };
  const canSend =
    canManage && !emailProblem && !running && !planning && willGet > 0;

  async function readFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text().catch(() => "");
    if (!text.trim()) {
      toast("That file is empty or couldn't be read.", "error");
      return;
    }
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(text)?.[1]?.trim();
    update({
      rawHtml: text,
      fileName: file.name,
      ...(draft.subject.trim() || !title ? {} : { subject: title }),
    });
  }

  async function sendTest() {
    if (!ready || emailProblem) return;
    setTesting(true);
    const result = await postJson("/api/email/test", {
      subject: draft.subject,
      preheader: draft.preheader,
      html: ready.html,
      kind: draft.kind,
      to: testTo,
    });
    setTesting(false);
    if (!result.ok) {
      toast(result.error ?? "The test didn't send. Try again.", "error");
      return;
    }
    toast("Test sent. Check the inbox (and the phone).", "success");
  }

  async function runBatches(campaignId: string, keys: string[]) {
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
    for (let i = 0; i < keys.length; i += EMAIL_SEND_BATCH) {
      if (stopRef.current) {
        tally.stopped = true;
        break;
      }
      const batch = keys.slice(i, i + EMAIL_SEND_BATCH);
      const result = await postJson<{
        sent: number;
        failed: number;
        skipped: number;
      }>(`/api/email/campaigns/${campaignId}/send`, { keys: batch });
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
    return tally;
  }

  async function sendAll() {
    if (!ready || !plan) return;
    const ok = await confirm({
      title: `Send “${draft.subject}” to ${plural(plan.willGet, "person", "people")}?`,
      message:
        "Each person gets their own name and code filled in. Once it's sent it can't be taken back.",
      confirmLabel: "Send now",
    });
    if (!ok) return;
    const started = await postJson<{ id: string; keys: string[] }>(
      "/api/email/campaigns",
      {
        subject: draft.subject,
        preheader: draft.preheader,
        html: ready.html,
        kind: draft.kind,
        selection,
      },
    );
    if (!started.ok || !started.id || !started.keys) {
      toast(started.error ?? "The send didn't start. Try again.", "error");
      return;
    }
    const tally = await runBatches(started.id, started.keys);
    toast(
      `${tally.stopped ? "Stopped. " : ""}Sent ${tally.sent}${
        tally.failed
          ? `, ${tally.failed} didn't go out (you can send them again from Sent emails)`
          : ""
      }${tally.skipped ? `, ${tally.skipped} skipped` : ""}.`,
      tally.failed ? "error" : "success",
    );
    if (!tally.stopped && !tally.failed) writeDraft(null);
    router.refresh();
  }

  async function startOver() {
    const ok = await confirm({
      title: "Start a new email?",
      message:
        "This clears the uploaded email, images and subject on this page.",
      confirmLabel: "Start over",
    });
    if (!ok) return;
    setDraft(EMPTY_DRAFT);
    setPrepared(null);
    setProgress(null);
    setPicked({ mode: "picked", keys: new Set() });
    setStep(1);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StepBar current={step} done={done} onGo={setStep} locked={running} />
        {draft.rawHtml && !running ? (
          <AdminButton variant="secondary" onClick={startOver}>
            Start a new email
          </AdminButton>
        ) : null}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {step === 1 ? (
            <Panel
              title="Upload the email"
              hint="An email designed elsewhere: its HTML file and the images it uses."
            >
              <div className="flex flex-col gap-4">
                <AiPromptBox />
                <Field label="What kind of email is it?">
                  <div className="flex flex-col gap-2">
                    {(["MARKETING", "SERVICE"] as const).map((kind) => (
                      <label
                        key={kind}
                        className="flex items-start gap-2 text-sm text-onwei-blue"
                      >
                        <input
                          type="radio"
                          name="email-kind"
                          checked={draft.kind === kind}
                          onChange={() => update({ kind })}
                          className="mt-1 accent-onwei-blue"
                        />
                        <span>
                          <span className="font-medium">
                            {EMAIL_KIND_LABELS[kind].label}
                          </span>
                          <span className="block text-xs text-onwei-blue/70">
                            {EMAIL_KIND_LABELS[kind].help}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </Field>
                <Field
                  label="Subject"
                  hint="Can use blanks too, e.g. “{{first_name}}, your mat ships Friday”."
                >
                  <AdminInput
                    value={draft.subject}
                    maxLength={200}
                    onChange={(e) => update({ subject: e.target.value })}
                  />
                </Field>
                <Field
                  label="Preview line (optional)"
                  hint="The short grey line inboxes show after the subject."
                >
                  <AdminInput
                    value={draft.preheader}
                    maxLength={250}
                    onChange={(e) => update({ preheader: e.target.value })}
                  />
                </Field>
                <Field
                  label="HTML file"
                  hint={
                    draft.fileName
                      ? `Using ${draft.fileName}. Pick another file to replace it.`
                      : "The .html file of the finished email (500KB at most)."
                  }
                >
                  <input
                    type="file"
                    accept=".html,.htm,text/html"
                    disabled={running}
                    onChange={(e) => {
                      void readFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="text-sm text-onwei-blue file:mr-3 file:rounded-full file:border-0 file:bg-onwei-blue file:px-3 file:py-1.5 file:text-onwei-beige"
                  />
                </Field>
                <details
                  open={pasting}
                  onToggle={(e) => setPasting(e.currentTarget.open)}
                >
                  <summary className="cursor-pointer text-sm text-onwei-blue">
                    Or paste the HTML (e.g. straight from the AI chat)
                  </summary>
                  <AdminTextarea
                    className="mt-2 min-h-40 w-full font-mono text-xs"
                    value={draft.rawHtml}
                    onChange={(e) =>
                      update({
                        rawHtml: e.target.value,
                        fileName: "pasted HTML",
                      })
                    }
                    placeholder="<!DOCTYPE html>..."
                  />
                </details>
                <ImagesField
                  images={draft.images}
                  disabled={running}
                  onAdd={(name, url) =>
                    setDraft((d) => ({
                      ...d,
                      images: { ...d.images, [name]: url },
                    }))
                  }
                  onRemove={(name) =>
                    setDraft((d) => {
                      const images = { ...d.images };
                      delete images[name];
                      return { ...d, images };
                    })
                  }
                />
                {ready ? (
                  <CheckList check={ready.check} />
                ) : preparing ? (
                  <div className="h-16 animate-pulse rounded-2xl bg-onwei-beige/70" />
                ) : null}
              </div>
              <StepNav
                onNext={() => setStep(2)}
                nextDisabled={Boolean(emailProblem)}
                note={emailProblem}
              />
            </Panel>
          ) : null}

          {step === 2 ? (
            <Panel
              title="Choose people"
              hint="Pick a list, then tick people one by one or tick everyone in it. Anyone who unsubscribed is always left out of offers."
            >
              <div className="flex flex-col gap-4">
                <PeopleStep
                  filter={filter}
                  onFilter={changeFilter}
                  picked={picked}
                  onPicked={setPicked}
                />
                {nobody ? null : (
                  <PlanSummary
                    plan={plan}
                    loading={planning}
                    kind={draft.kind}
                  />
                )}
              </div>
              <StepNav
                onBack={() => setStep(1)}
                onNext={() => setStep(3)}
                nextDisabled={!done[2]}
                note={
                  nobody
                    ? "Tick at least one person."
                    : planning || !plan
                      ? "Counting..."
                      : willGet === 0
                        ? "Nobody ticked can get this email."
                        : null
                }
              />
            </Panel>
          ) : null}

          {step === 3 ? (
            <Panel title="Check and send">
              <div className="flex flex-col gap-5">
                <dl className="grid gap-3 rounded-2xl bg-onwei-beige/60 p-4 text-sm text-onwei-blue sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-onwei-blue/60">Email</dt>
                    <dd className="font-medium">{draft.subject}</dd>
                    <dd className="text-xs">
                      {EMAIL_KIND_LABELS[draft.kind].label}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-onwei-blue/60">People</dt>
                    <dd className="font-medium">
                      {emailSelectionLabel(selection)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-onwei-blue/60">Will get it</dt>
                    <dd className="font-grotesk text-2xl font-semibold">
                      {willGet.toLocaleString("en-IN")}
                    </dd>
                  </div>
                </dl>
                {ready && ready.check.warnings.length ? (
                  <p className="text-sm text-onwei-blue/80">
                    {plural(ready.check.warnings.length, "thing")} worth a look
                    on the Email step. Sending is still allowed.
                  </p>
                ) : null}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Field
                    label="Send a test to"
                    hint="Uses the sample values (Priya, WEI4821). The subject starts with [Test]."
                    className="sm:flex-1"
                  >
                    <AdminInput
                      type="email"
                      value={testTo}
                      onChange={(e) => setTestTo(e.target.value)}
                    />
                  </Field>
                  <AdminButton
                    variant="secondary"
                    onClick={sendTest}
                    disabled={
                      !canManage ||
                      testing ||
                      Boolean(emailProblem) ||
                      !testTo.trim()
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
                        onClick={() => setStep(2)}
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
                      Ask someone who can manage the newsletter to send this.
                    </span>
                  ) : null}
                </div>
              </div>
            </Panel>
          ) : null}
        </div>

        <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <Preview
            html={ready?.html ?? null}
            subject={draft.subject}
            preheader={draft.preheader}
          />
        </aside>
      </div>
    </div>
  );
}
