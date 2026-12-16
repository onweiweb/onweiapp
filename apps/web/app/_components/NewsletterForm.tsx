"use client";

import { useId, useState } from "react";
import { Button } from "@onwei/ui";
import { ConsentNotice } from "./ConsentCheckbox";
import { metaTrack, newMetaEventId } from "../../lib/analytics/metaPixel";

type Status = "idle" | "submitting" | "success" | "already" | "error";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const inputId = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");

    // Shared with our server's "Lead" copy for Meta.
    const metaEventId = newMetaEventId();
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent: true, metaEventId }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        alreadySubscribed?: boolean;
        reason?: string;
      };

      if (!data.ok) {
        setStatus("error");
        return;
      }

      setStatus(data.alreadySubscribed ? "already" : "success");
      if (!data.alreadySubscribed && metaEventId)
        metaTrack("Lead", { content_name: "newsletter" }, metaEventId);
      setEmail("");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-[21rem] flex-col items-start gap-4 desk:mx-0 desk:max-w-[26.5625rem]"
    >
      <label htmlFor={inputId} className="sr-only">
        Email address
      </label>
      <input
        id={inputId}
        type="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="EMAIL ADDRESS"
        className="h-11 w-full rounded-[31.25rem] border border-onwei-beige bg-transparent px-5 font-cta text-[0.75rem] uppercase desk:h-12 desk:text-cta text-onwei-beige placeholder:text-onwei-beige placeholder:opacity-100 focus:outline-none focus:shadow-[inset_0_0_0_1px_currentColor] hover:shadow-[inset_0_0_0_1px_currentColor]"
      />
      <ConsentNotice
        tone="beige"
        lead="By submitting, you agree to receive Onwei emails and accept the"
        links={["privacy"]}
      />
      <Button
        type="submit"
        disabled={status === "submitting"}
        className="flex w-full items-center justify-center rounded-[1.875rem] bg-onwei-beige px-6 py-[0.6875rem] font-grotesk text-[length:max(0.75rem,11px)] uppercase leading-none text-onwei-purple desk:py-3 desk:text-label disabled:opacity-70"
      >
        {status === "submitting" ? "submitting..." : "submit"}
      </Button>
      <p
        role="status"
        className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-beige"
      >
        {status === "success" && "You're on the list, welcome to Onwei."}
        {status === "already" && "You're already subscribed."}
        {status === "error" && "Something went wrong. Please try again."}
      </p>
    </form>
  );
}
