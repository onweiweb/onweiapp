"use client";

import { useId, useState } from "react";
import { MESSAGE_INPUT, PILL_INPUT } from "@/_components/formStyles";

const LABELS = ["Not for me", "Okay", "Good", "Great", "Love it"];

const ERRORS: Record<string, string> = {
  INVALID_RATING: "Pick a rating from 1 to 5 stars.",
  TITLE_TOO_LONG: "Keep the title a little shorter.",
  BODY_TOO_SHORT: "Tell us a little more (at least a sentence).",
  BODY_TOO_LONG: "That's a bit long. Keep it under 1,500 characters.",
  INVALID_NAME: "Add the name to show with your review.",
  ALREADY_REVIEWED: "You've already reviewed this one. Thank you!",
  BAD_LINK: "This link doesn't work any more. Open it again from the email.",
  RATE_LIMITED: "You've sent a few already. Try again in a little while.",
};

/** Stars, title, review and name, for the emailed review link. */
export function OrderReviewForm({
  token,
  initialRating,
  initialName,
}: {
  token: string;
  initialRating: number;
  initialName: string;
}) {
  const id = useId();
  const [rating, setRating] = useState(initialRating);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [name, setName] = useState(initialName);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <p className="font-display text-[length:max(1.5rem,20px)] font-bold uppercase leading-none">
          Thank you!
        </p>
        <p className="font-grotesk leading-[1.6]">
          Your review is in. It shows on the site once our team has had a look,
          usually within a day or two.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5 text-onwei-blue"
      onSubmit={async (event) => {
        event.preventDefault();
        if (rating < 1) return setError(ERRORS.INVALID_RATING!);
        setSending(true);
        setError(null);
        const response = await fetch("/api/reviews/order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            rating,
            title: title.trim() || undefined,
            body,
            name,
          }),
        }).catch(() => null);
        const data = (await response?.json().catch(() => null)) as {
          ok: boolean;
          reason?: string;
        } | null;
        setSending(false);
        if (data?.ok) return setDone(true);
        setError(
          ERRORS[data?.reason ?? ""] ??
            "That didn't send. Check your connection and try again.",
        );
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.06em]">
          Your rating
        </legend>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={rating === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}: ${LABELS[n - 1]}`}
              onClick={() => setRating(n)}
              className={`text-[length:max(2rem,28px)] leading-none ${n <= rating ? "text-[#e0a800]" : "text-onwei-blue/25"}`}
            >
              ★
            </button>
          ))}
        </div>
        {rating > 0 ? (
          <p className="font-grotesk text-[length:max(0.8125rem,11px)]">
            {LABELS[rating - 1]}
          </p>
        ) : null}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-title`}
          className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.06em]"
        >
          Title (optional)
        </label>
        <input
          id={`${id}-title`}
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          className={`${PILL_INPUT} normal-case`}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-body`}
          className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.06em]"
        >
          Your review
        </label>
        <textarea
          id={`${id}-body`}
          value={body}
          maxLength={1500}
          onChange={(event) => setBody(event.target.value)}
          placeholder="How has it been? What do you like, what would you change?"
          className={MESSAGE_INPUT}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-name`}
          className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.06em]"
        >
          Name to show with your review
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={40}
          autoComplete="given-name"
          onChange={(event) => setName(event.target.value)}
          className={`${PILL_INPUT} normal-case`}
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="font-grotesk text-[length:max(0.8125rem,11px)] text-[#b91c1c]"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={sending}
        className="flex h-12 items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige disabled:opacity-60"
      >
        {sending ? "Sending..." : "Send my review"}
      </button>
    </form>
  );
}
