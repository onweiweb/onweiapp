"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChooseInsidersButton } from "./_chooseInsiders";
import {
  AdminButton,
  AdminCard,
  AdminInput,
  Field,
  useConfirm,
  useToast,
} from "../_components/ui";

async function send(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<{ ok: boolean; error?: string } & Record<string, unknown>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await response.json()) as { ok: boolean; error?: string };
  } catch {
    return {
      ok: false,
      error: "Something went wrong. Check your connection and try again.",
    };
  }
}

/** Default Insider % with Save kept off until the number changes. */
export function DefaultPercentForm({ initial }: { initial: number }) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState(String(initial));
  const [baseline, setBaseline] = useState(String(initial));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await send("/api/insiders/default-percent", "PATCH", {
      percent: Number(value),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "That didn't save. Try again.");
      return;
    }
    setBaseline(value);
    toast("Insider discount saved.", "success");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-wrap items-start gap-3">
      <Field
        label="Insider discount (%)"
        hint="Every Insider gets this, unless their signup date falls in a tier below."
        error={error}
        className="w-72"
      >
        <AdminInput
          type="number"
          min={1}
          max={90}
          step={1}
          inputMode="numeric"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
      <AdminButton
        type="submit"
        className="mt-[1.6rem]"
        disabled={saving || value === baseline}
      >
        {saving ? "Saving..." : "Save"}
      </AdminButton>
    </form>
  );
}

export interface TierRow {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  percent: number;
}

const EMPTY_TIER = { label: "", startDate: "", endDate: "", percent: "" };

/** Add or edit one tier. `tier` set means edit. */
export function TierForm({
  tier,
  onDone,
}: {
  tier?: TierRow;
  onDone?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const start = tier ? { ...tier, percent: String(tier.percent) } : EMPTY_TIER;
  const [values, setValues] = useState(start);
  const [baseline, setBaseline] = useState(JSON.stringify(start));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const body = { ...values, percent: Number(values.percent) };
    const result = tier
      ? await send(`/api/insiders/tiers/${tier.id}`, "PATCH", body)
      : await send("/api/insiders/tiers", "POST", body);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "That didn't save. Try again.");
      return;
    }
    toast(tier ? "Tier updated." : "Tier added.", "success");
    if (tier) setBaseline(JSON.stringify(values));
    else setValues(EMPTY_TIER);
    onDone?.();
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Name" hint='For you only, e.g. "First week".'>
          <AdminInput
            value={values.label}
            maxLength={60}
            onChange={(event) =>
              setValues({ ...values, label: event.target.value })
            }
          />
        </Field>
        <Field label="Signed up from">
          <AdminInput
            type="date"
            value={values.startDate}
            onChange={(event) =>
              setValues({ ...values, startDate: event.target.value })
            }
          />
        </Field>
        <Field label="Signed up until" hint="This day counts too.">
          <AdminInput
            type="date"
            value={values.endDate}
            onChange={(event) =>
              setValues({ ...values, endDate: event.target.value })
            }
          />
        </Field>
        <Field label="Discount (%)">
          <AdminInput
            type="number"
            min={1}
            max={90}
            step={1}
            inputMode="numeric"
            value={values.percent}
            onChange={(event) =>
              setValues({ ...values, percent: event.target.value })
            }
          />
        </Field>
      </div>
      {error ? <p className="text-sm text-onwei-black">{error}</p> : null}
      <div className="flex gap-2">
        <AdminButton type="submit" disabled={saving || !dirty}>
          {saving ? "Saving..." : tier ? "Save tier" : "Add tier"}
        </AdminButton>
        {onDone && tier ? (
          <AdminButton type="button" variant="secondary" onClick={onDone}>
            Cancel
          </AdminButton>
        ) : null}
      </div>
    </form>
  );
}

export function TierActions({ tier }: { tier: TierRow }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState(false);

  async function remove() {
    const ok = await confirm({
      title: `Remove "${tier.label}"?`,
      message: `Insiders who signed up in these dates go back to the default discount from now on. Past orders keep what they got.`,
      confirmLabel: "Remove tier",
      danger: true,
    });
    if (!ok) return;
    const result = await send(`/api/insiders/tiers/${tier.id}`, "DELETE");
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast("Tier removed.", "success");
    router.refresh();
  }

  if (editing) {
    return (
      <AdminCard className="mt-2">
        <TierForm tier={tier} onDone={() => setEditing(false)} />
      </AdminCard>
    );
  }
  return (
    <div className="flex gap-2">
      <AdminButton
        type="button"
        variant="secondary"
        onClick={() => setEditing(true)}
      >
        Edit
      </AdminButton>
      <AdminButton type="button" variant="secondary" onClick={remove}>
        Remove
      </AdminButton>
    </div>
  );
}

export function CreateCodesButton({ missing }: { missing: number }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const result = await send("/api/insiders/codes", "POST");
    setBusy(false);
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast(`Created ${String(result.created)} codes.`, "success");
    router.refresh();
  }

  return (
    <AdminButton type="button" onClick={run} disabled={busy || missing === 0}>
      {busy ? "Creating..." : `Create ${missing} missing codes`}
    </AdminButton>
  );
}

export function FillCardsButton({
  toAdd,
  firstTime,
}: {
  toAdd: number;
  firstTime: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  async function run() {
    const ok = await confirm({
      title: firstTime ? "Set up the printed cards?" : "Top up the cards?",
      message: `This makes ${toAdd} new card ${toAdd === 1 ? "code" : "codes"}. Once a card is made it can't be changed or removed, so only do this when you're ready to print.`,
      confirmLabel: firstTime ? "Set up cards" : "Top up",
    });
    if (!ok) return;
    setBusy(true);
    const result = await send("/api/insiders/printed-cards/fill", "POST");
    setBusy(false);
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    const added =
      Number(result.addedForMembers ?? 0) + Number(result.addedFree ?? 0);
    toast(
      added === 0
        ? "Nothing to add, the cards are already set up."
        : `Made ${added} card codes.`,
      "success",
    );
    router.refresh();
  }

  return (
    <AdminButton
      type="button"
      onClick={run}
      disabled={busy || toAdd === 0}
      className="self-start"
    >
      {busy
        ? "Making codes..."
        : toAdd === 0
          ? "Nothing to add"
          : firstTime
            ? `Set up ${toAdd} cards`
            : `Add ${toAdd} cards`}
    </AdminButton>
  );
}

/** A new print run: make N more cards on top of the ones already made. */
export function MakeMoreCardsForm({
  nextCard,
  membersWithoutCard,
  max,
}: {
  nextCard: number;
  membersWithoutCard: number;
  max: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [count, setCount] = useState("200");
  const [busy, setBusy] = useState(false);
  const n = Number(count);
  const valid = Number.isInteger(n) && n >= 1 && n <= max;
  const forMembers = valid ? Math.min(membersWithoutCard, n) : 0;

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    const ok = await confirm({
      title: `Make ${n} more cards?`,
      message: `This makes cards ${nextCard} to ${nextCard + n - 1}${forMembers > 0 ? `. The first ${forMembers} go to Insiders whose code isn't on a card yet` : ""}. Once a card is made it can't be changed or removed, so only do this when you're ready to print.`,
      confirmLabel: `Make ${n} cards`,
    });
    if (!ok) return;
    setBusy(true);
    const result = await send("/api/insiders/printed-cards/batch", "POST", {
      count: n,
    });
    setBusy(false);
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast(
      `Made cards ${String(result.firstCard)} to ${String(result.lastCard)}. Download them for the printer below.`,
      "success",
    );
    router.refresh();
  }

  return (
    <form onSubmit={run} className="flex flex-wrap items-end gap-3">
      <Field
        label="How many cards"
        hint={`Up to ${max} at a time. They're numbered from ${nextCard}.`}
      >
        <AdminInput
          type="number"
          min={1}
          max={max}
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          disabled={busy}
          className="w-32"
        />
      </Field>
      <AdminButton type="submit" disabled={busy || !valid}>
        {busy ? "Making codes..." : valid ? `Make ${n} cards` : "Make cards"}
      </AdminButton>
    </form>
  );
}

/**
 * Test send, then the real send in batches until nobody is left. Shows
 * progress as it goes; stopping the page midway is safe (nobody is emailed
 * twice, the rest go out on the next press).
 */
// Resend's free plan allows 100 emails a day, so a big list goes out over
// a few days: send up to the day's number, then press again tomorrow.
const DAILY_DEFAULT = 100;

export function EmailSender({ toEmail }: { toEmail: number }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [limit, setLimit] = useState(String(Math.min(DAILY_DEFAULT, toEmail)));
  const [progress, setProgress] = useState<{
    sent: number;
    failed: number;
  } | null>(null);
  const howMany = Math.max(0, Math.min(Number(limit) || 0, toEmail));

  async function sendTest() {
    setTesting(true);
    const result = await send("/api/insiders/email/test", "POST");
    setTesting(false);
    if (!result.ok) {
      toast(result.error ?? "The test email didn't go out.", "error");
      return;
    }
    toast(`Test email sent to ${String(result.sentTo)}.`, "success");
  }

  async function sendAll() {
    const left = toEmail - howMany;
    const ok = await confirm({
      title: `Email ${howMany} Insiders now?`,
      message: `Each person gets their own code and address link. This can't be taken back once sent.${left > 0 ? ` ${left} will still be waiting; send them another day.` : ""} Did the test email look right?`,
      confirmLabel: `Send to ${howMany} people`,
    });
    if (!ok) return;

    setSending(true);
    let sent = 0;
    let failed = 0;
    let whatsappSent = 0;
    let whatsappFailed = 0;
    setProgress({ sent, failed });
    while (sent < howMany) {
      const result = await send("/api/insiders/email/send", "POST", {
        max: Math.min(20, howMany - sent),
      });
      if (!result.ok) {
        toast(
          result.error ?? "Sending stopped. Press send again to carry on.",
          "error",
        );
        break;
      }
      sent += Number(result.sent);
      failed += Number(result.failed);
      whatsappSent += Number(result.whatsappSent ?? 0);
      whatsappFailed += Number(result.whatsappFailed ?? 0);
      setProgress({ sent, failed });
      // Stop when nobody is left, or a whole batch failed (provider problem,
      // often the day's limit).
      if (Number(result.remaining) === 0 || Number(result.sent) === 0) break;
    }
    setSending(false);
    const whatsappNote =
      whatsappSent + whatsappFailed > 0
        ? ` WhatsApp: ${whatsappSent} sent${whatsappFailed > 0 ? `, ${whatsappFailed} didn't go out (see WhatsApp page)` : ""}.`
        : "";
    toast(
      (failed > 0
        ? `Sent ${sent}. ${failed} didn't go out (the day's limit may be reached); they'll go with the next send.`
        : `Sent ${sent} emails.`) + whatsappNote,
      failed > 0 || whatsappFailed > 0 ? "error" : "success",
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <AdminButton
          type="button"
          variant="secondary"
          onClick={sendTest}
          disabled={testing || sending}
        >
          {testing ? "Sending test..." : "Send me a test first"}
        </AdminButton>
        <ChooseInsidersButton disabled={testing || sending} />
        <Field
          label="How many to send now"
          hint="100 a day on the free email plan. Sign-in codes count too."
          className="w-56"
        >
          <AdminInput
            type="number"
            min={1}
            max={toEmail}
            value={limit}
            disabled={sending}
            onChange={(e) => setLimit(e.target.value)}
          />
        </Field>
        <AdminButton
          type="button"
          onClick={sendAll}
          disabled={sending || howMany === 0}
        >
          {sending ? "Sending..." : `Email codes to ${howMany} Insiders`}
        </AdminButton>
      </div>
      {progress ? (
        <p role="status" className="text-sm text-onwei-blue/80">
          {sending ? "Sending... " : ""}
          {progress.sent} sent
          {progress.failed > 0 ? `, ${progress.failed} didn't go out` : ""}.
          {sending ? " Keep this page open." : ""}
        </p>
      ) : null}
    </div>
  );
}
