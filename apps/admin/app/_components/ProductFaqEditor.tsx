"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminButton,
  AdminCard,
  AdminInput,
  AdminTextarea,
  EmptyState,
  Field,
  useConfirm,
  useToast,
} from "./ui";

export interface ProductFaqRow {
  id: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
}

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  return ((await response?.json().catch(() => null)) ?? {
    ok: false,
    error: "That didn't save. Try again.",
  }) as { ok: boolean; error?: string };
}

/**
 * This product's FAQs, shown on its product page above the comparison table.
 * With none here, the page shows the shop-wide questions instead.
 */
export function ProductFaqEditor({
  productId,
  faqs,
}: {
  productId: string;
  faqs: ProductFaqRow[];
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const data = await send(`/api/products/${productId}/faqs`, "POST", {
      question,
      answer,
    });
    setBusy(false);
    if (!data.ok) return setError(data.error ?? "That didn't save.");
    setQuestion("");
    setAnswer("");
    toast("Question added.", "success");
    router.refresh();
  }

  async function patch(faq: ProductFaqRow, body: Partial<ProductFaqRow>) {
    const data = await send(`/api/faqs/${faq.id}`, "PATCH", body);
    if (!data.ok) return toast(data.error ?? "That didn't save.", "error");
    router.refresh();
  }

  async function remove(faq: ProductFaqRow) {
    const ok = await confirm({
      title: "Delete this question?",
      message: `"${faq.question}" comes off the product page.`,
      confirmLabel: "Delete",
    });
    if (!ok) return;
    const data = await send(`/api/faqs/${faq.id}`, "DELETE");
    if (!data.ok) return toast(data.error ?? "That didn't delete.", "error");
    toast("Question deleted.", "success");
    router.refresh();
  }

  /** Swaps a question with its neighbour. */
  async function move(index: number, by: -1 | 1) {
    const a = faqs[index];
    const b = faqs[index + by];
    if (!a || !b) return;
    await Promise.all([
      send(`/api/faqs/${a.id}`, "PATCH", { sortOrder: b.sortOrder }),
      send(`/api/faqs/${b.id}`, "PATCH", {
        sortOrder: a.sortOrder === b.sortOrder ? a.sortOrder + by : a.sortOrder,
      }),
    ]);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <AdminCard className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-onwei-blue">
          Questions for this product
        </h2>
        <p className="text-sm text-onwei-blue/70">
          Shown on this product&apos;s page, in this order. If there are none,
          the page shows the shop-wide questions instead.
        </p>
      </AdminCard>

      {faqs.length === 0 ? (
        <EmptyState
          title="No questions yet"
          description="Add the questions shoppers ask about this product."
        />
      ) : (
        faqs.map((faq, index) => (
          <FaqRow
            key={faq.id}
            faq={faq}
            first={index === 0}
            last={index === faqs.length - 1}
            onSave={(body) => patch(faq, body)}
            onToggle={() => patch(faq, { isActive: !faq.isActive })}
            onDelete={() => remove(faq)}
            onMove={(by) => move(index, by)}
          />
        ))
      )}

      <AdminCard className="flex flex-col gap-3">
        <h3 className="font-semibold text-onwei-blue">Add a question</h3>
        <form onSubmit={add} className="flex flex-col gap-3">
          <Field label="Question">
            <AdminInput
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Is this paddle good for beginners?"
              maxLength={200}
            />
          </Field>
          <Field label="Answer">
            <AdminTextarea
              rows={3}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              maxLength={2000}
            />
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-onwei-black">
              {error}
            </p>
          ) : null}
          <AdminButton
            type="submit"
            disabled={busy || !question.trim() || !answer.trim()}
            className="self-start"
          >
            {busy ? "Adding..." : "Add question"}
          </AdminButton>
        </form>
      </AdminCard>
    </div>
  );
}

function FaqRow({
  faq,
  first,
  last,
  onSave,
  onToggle,
  onDelete,
  onMove,
}: {
  faq: ProductFaqRow;
  first: boolean;
  last: boolean;
  onSave: (body: { question: string; answer: string }) => Promise<unknown>;
  onToggle: () => void;
  onDelete: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  const [question, setQuestion] = useState(faq.question);
  const [answer, setAnswer] = useState(faq.answer);
  const [baseline, setBaseline] = useState(
    JSON.stringify([faq.question, faq.answer]),
  );
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify([question, answer]) !== baseline;

  return (
    <AdminCard
      className={`flex flex-col gap-3 ${faq.isActive ? "" : "opacity-60"}`}
    >
      <Field label="Question">
        <AdminInput
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
        />
      </Field>
      <Field label="Answer">
        <AdminTextarea
          rows={3}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={2000}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <AdminButton
          type="button"
          disabled={!dirty || saving}
          onClick={async () => {
            setSaving(true);
            await onSave({ question, answer });
            setBaseline(JSON.stringify([question, answer]));
            setSaving(false);
          }}
        >
          {saving ? "Saving..." : "Save"}
        </AdminButton>
        <AdminButton type="button" variant="secondary" onClick={onToggle}>
          {faq.isActive ? "Hide" : "Show"}
        </AdminButton>
        <AdminButton
          type="button"
          variant="secondary"
          disabled={first}
          onClick={() => onMove(-1)}
        >
          Move up
        </AdminButton>
        <AdminButton
          type="button"
          variant="secondary"
          disabled={last}
          onClick={() => onMove(1)}
        >
          Move down
        </AdminButton>
        <AdminButton type="button" variant="danger" onClick={onDelete}>
          Delete
        </AdminButton>
        {faq.isActive ? null : (
          <span className="text-sm text-onwei-blue/70">Hidden</span>
        )}
      </div>
    </AdminCard>
  );
}
