"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CartView } from "@onwei/core";
import { track } from "../../../lib/analytics/track";
import { useCart, type SessionInfo } from "./CartProvider";
import { ConsentNotice } from "../ConsentCheckbox";
import { FieldError } from "../FieldError";
import { SIGN_IN_ERRORS } from "../../../lib/messages/commerce";
import { metaTrack, newMetaEventId } from "../../../lib/analytics/metaPixel";
import {
  loadSignInOptions,
  phoneChannels,
  useSignInOptions,
} from "./useSignInOptions";

type Channel = "EMAIL" | "SMS" | "WHATSAPP";

const INPUT =
  "h-12 w-full rounded-full border border-onwei-blue bg-onwei-white px-5 font-grotesk text-[length:max(0.9375rem,16px)] text-onwei-blue placeholder:text-onwei-blue/50 focus:outline-none focus:shadow-[inset_0_0_0_1px_currentColor] hover:shadow-[inset_0_0_0_1px_currentColor] focus-visible:ring-2 focus-visible:ring-onwei-blue";
const PRIMARY =
  "flex h-12 w-full items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige disabled:opacity-60";
const SECONDARY =
  "flex h-12 w-full items-center justify-center rounded-full border border-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-blue disabled:opacity-60";

export function looksLikePhone(value: string): boolean {
  return /^[+\d\s()-]{8,}$/.test(value.trim()) && !value.includes("@");
}

/** "WEI1234" (spaces and case ignored): an Insider ID. */
export function looksLikeInsiderId(value: string): boolean {
  return /^WEI\d{4}$/.test(value.replace(/\s+/g, "").toUpperCase());
}

async function post(url: string, body: unknown) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Never leave the button on "Sending..." forever if the server or a
      // phone provider doesn't answer (owner, 2026-12-11).
      signal: AbortSignal.timeout(25_000),
    });
    return (await response.json()) as {
      ok: boolean;
      reason?: string;
      identifier?: string;
      /** Signing in by Insider ID: the last digits of the member's number. */
      sentTo?: string | null;
      /** The channel the code really went by (SMS when WhatsApp failed). */
      sentVia?: Channel;
      resendAfterSeconds?: number;
      needsName?: boolean;
      isNewCustomer?: boolean;
      /** Signing in: the account and the bag, so nobody asks again. */
      session?: SessionInfo | null;
      cart?: CartView | null;
    };
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, reason: timedOut ? "TIMEOUT" : "NETWORK" };
  }
}

/**
 * Sign in with an email, a mobile number or an Insider ID, and a 6-digit
 * code. Phones and Insider IDs pick WhatsApp or SMS; with an Insider ID the
 * code goes to the member's number. Used by the entry pop-up, checkout, the
 * bag's Insider box and /login. The same component links a missing contact
 * on the account page (`mode="link"`, no Insider IDs there).
 */
/** "Sending" with three soft dots, while a code is on its way. */
function Sending() {
  return (
    <span>
      Sending
      <span aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="ui-dot"
            style={{ animationDelay: `${i * 0.16}s` }}
          >
            .
          </span>
        ))}
      </span>
    </span>
  );
}

export function SignInPanel({
  onDone,
  mode = "signIn",
  heading,
  intro,
  initialContact = "",
  autoSend = false,
  onUnknownInsider,
}: {
  /** After a sign-in: the account and bag are already loaded. */
  onDone: (result: { needsName: boolean }) => void | Promise<void>;
  mode?: "signIn" | "link";
  heading?: string;
  intro?: string;
  /** Start with this typed in (for example an Insider ID from the bag). */
  initialContact?: string;
  /**
   * Send the code to initialContact straight away (owner, 2026-12-16: the
   * bag's Insider box already asked for the number, so no second button).
   */
  autoSend?: boolean;
  /** The Insider ID typed in isn't one of ours. */
  onUnknownInsider?: () => void;
}) {
  const [step, setStep] = useState<"contact" | "code">("contact");
  // Which way the last step change went, for its slide (none on first show).
  const [dir, setDir] = useState<"next" | "back" | null>(null);
  // A wrong code shakes the box once.
  const [shaking, setShaking] = useState(false);
  const [contact, setContact] = useState(initialContact);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState<Channel>("EMAIL");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // The code was right and the page is getting ready: the box says so and
  // taps elsewhere are held off (owner, 2026-12-18).
  const [finishing, setFinishing] = useState(false);
  const [slowFinish, setSlowFinish] = useState(false);
  const { applySignIn } = useCart();
  // Which button asked for the code, so only that one says "Sending...".
  const [sendingVia, setSendingVia] = useState<Channel | null>(null);
  const [wait, setWait] = useState(0);
  const contactId = useId();
  const codeId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const insiderId = mode === "signIn" && looksLikeInsiderId(contact);
  const phone = insiderId || looksLikePhone(contact);
  const options = useSignInOptions();
  const phoneWays = phoneChannels(options);
  // A way the shopper typed that is switched off in admin.
  const paused = phone
    ? phoneWays.length === 0
      ? SIGN_IN_ERRORS.PHONE_OFF!
      : null
    : contact.includes("@") && !options.email
      ? SIGN_IN_ERRORS.EMAIL_OFF!
      : null;
  const requestUrl =
    mode === "link" ? "/api/account/contact/request" : "/api/auth/request-otp";
  const verifyUrl =
    mode === "link" ? "/api/account/contact/verify" : "/api/auth/verify-otp";

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  // Once only, even when React runs effects twice in development: a second
  // run would send a second code.
  const autoSent = useRef(false);
  useEffect(() => {
    if (!autoSend || autoSent.current || !initialContact.trim()) return;
    autoSent.current = true;
    const typed = initialContact.trim();
    const byPhone =
      (mode === "signIn" && looksLikeInsiderId(typed)) || looksLikePhone(typed);
    void loadSignInOptions().then((switches) => {
      const ways = phoneChannels(switches);
      // Switched off in admin: leave the form up, which says so.
      if (byPhone ? ways.length === 0 : !switches.email) return;
      void sendCode(byPhone ? ways[0]! : "EMAIL");
    });
    // sendCode reads the state set up from initialContact on first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend, initialContact]);

  async function sendCode(via: Channel) {
    setError(null);
    if (!contact.trim()) {
      setError(
        phone
          ? SIGN_IN_ERRORS.INVALID_PHONE!
          : mode === "signIn"
            ? "Enter your email, mobile number or Insider ID."
            : "Enter your email or mobile number.",
      );
      return;
    }
    setWorking(true);
    setSendingVia(via);
    const data = await post(requestUrl, {
      identifier: contact.trim(),
      channel: via,
    });
    setWorking(false);
    setSendingVia(null);
    if (!data.ok) {
      if (data.reason === "UNKNOWN_INSIDER" && onUnknownInsider) {
        onUnknownInsider();
        return;
      }
      setError(
        SIGN_IN_ERRORS[data.reason ?? "NETWORK"] ?? SIGN_IN_ERRORS.NETWORK!,
      );
      return;
    }
    setChannel(data.sentVia ?? via);
    setSentTo(data.sentTo ?? null);
    setIdentifier(data.identifier ?? contact.trim());
    setWait(data.resendAfterSeconds ?? 30);
    setCode("");
    setDir("next");
    setStep("code");
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) {
      setError("Enter the 6-digit code.");
      return;
    }
    await checkCode(digits);
  }

  // Checked as soon as the 6th digit is typed or filled in from the SMS
  // (owner, 2026-12-23: fewer taps to pay); the button stays as a fallback.
  async function checkCode(digits: string) {
    if (working || finishing) return;
    setError(null);
    setWorking(true);
    const startedAt = performance.now();
    // Shared with our server's "registration" copy when this is a new account.
    const metaEventId = mode === "signIn" ? newMetaEventId() : undefined;
    const data = await post(verifyUrl, {
      identifier,
      channel,
      code: digits,
      consent: true,
      metaEventId,
    });
    setWorking(false);
    if (!data.ok) {
      setError(
        SIGN_IN_ERRORS[data.reason ?? "NETWORK"] ?? SIGN_IN_ERRORS.NETWORK!,
      );
      // Cleared for a fresh try, with a short shake.
      setShaking(true);
      setCode("");
      codeRef.current?.focus();
      return;
    }
    if (data.isNewCustomer && metaEventId)
      metaTrack(
        "CompleteRegistration",
        { content_name: channel.toLowerCase() },
        metaEventId,
      );
    if (mode !== "signIn") {
      await onDone({ needsName: Boolean(data.needsName) });
      return;
    }
    const verifyMs = Math.round(performance.now() - startedAt);
    setFinishing(true);
    const slow = setTimeout(() => setSlowFinish(true), 8000);
    try {
      await applySignIn({
        session: data.session ?? null,
        cart: data.cart ?? null,
      });
      await onDone({ needsName: Boolean(data.needsName) });
    } finally {
      clearTimeout(slow);
      track("sign_in_finished", {
        channel: channel.toLowerCase(),
        verify_ms: verifyMs,
        total_ms: Math.round(performance.now() - startedAt),
        one_trip: Boolean(data.session && data.cart),
      });
      setFinishing(false);
      setSlowFinish(false);
    }
  }

  const where =
    channel === "EMAIL"
      ? identifier
      : `${channel === "WHATSAPP" ? "WhatsApp" : "SMS"} on ${sentTo ? `the number on your Insider ID (${sentTo})` : identifier}`;

  return (
    <div className="flex flex-col gap-4 text-onwei-blue">
      {heading ? (
        <h2 className="font-display text-[length:max(1.75rem,22px)] font-bold uppercase leading-none">
          {heading}
        </h2>
      ) : null}
      {step === "contact" ? (
        <form
          className={`flex flex-col gap-3 ${dir === "back" ? "step-back" : ""}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (paused) return;
            void sendCode(phone ? (phoneWays[0] ?? "WHATSAPP") : "EMAIL");
          }}
        >
          {intro ? (
            <p className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.5]">
              {intro}
            </p>
          ) : null}
          <label
            htmlFor={contactId}
            className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em]"
          >
            {mode === "signIn"
              ? "Email, mobile number or Insider ID"
              : "Email or mobile number"}
          </label>
          <input
            id={contactId}
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
              setError(null);
            }}
            autoComplete="username"
            inputMode={phone && !insiderId ? "tel" : "email"}
            placeholder={
              mode === "signIn" ? "Email, Phone or WEI code" : "Email or Phone"
            }
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${contactId}-error` : undefined}
            // Typed text stays 16px (smaller zooms the page on iPhones); the
            // hint is smaller and plain (owner, 2026-12-23).
            className={`${INPUT} placeholder:text-[length:max(0.8125rem,12px)]`}
          />
          <FieldError id={`${contactId}-error`} message={error ?? undefined} />
          {paused ? (
            <p
              role="status"
              className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.5]"
            >
              {paused}
            </p>
          ) : phone && phoneWays.length === 2 ? (
            <div className="grid grid-cols-1 gap-2 desk:grid-cols-2">
              <button type="submit" disabled={working} className={PRIMARY}>
                {sendingVia === "WHATSAPP" ? <Sending /> : "Code on WhatsApp"}
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => sendCode("SMS")}
                className={SECONDARY}
              >
                {sendingVia === "SMS" ? <Sending /> : "Code by SMS"}
              </button>
            </div>
          ) : (
            <button type="submit" disabled={working} className={PRIMARY}>
              {sendingVia ? <Sending /> : "Send me a code"}
            </button>
          )}
        </form>
      ) : (
        <form
          className={`flex flex-col gap-3 ${dir === "next" ? "step-next" : ""}`}
          onSubmit={verify}
        >
          <p className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.5]">
            We sent a 6-digit code to {where}.{" "}
            <button
              type="button"
              onClick={() => {
                setDir("back");
                setStep("contact");
                setError(null);
              }}
              className="underline underline-offset-2"
            >
              Change
            </button>
          </p>
          <label
            htmlFor={codeId}
            className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em]"
          >
            Code
          </label>
          <div
            className={`relative ${shaking ? "ui-shake" : ""}`}
            onAnimationEnd={() => setShaking(false)}
          >
            <input
              ref={codeRef}
              id={codeId}
              value={code}
              onChange={(event) => {
                const next = event.target.value
                  .replace(/[^\d]/g, "")
                  .slice(0, 6);
                setCode(next);
                setError(null);
                if (next.length === 6 && next !== code) void checkCode(next);
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${codeId}-error` : undefined}
              className={`${INPUT} text-center tracking-[0.5em]`}
            />
            {/* Checking the code: a thin line runs along the box. */}
            {working && !sendingVia ? (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-6 bottom-1.5 h-[2px] overflow-hidden rounded-full"
              >
                <span className="ui-sweep block h-full w-2/5 rounded-full bg-onwei-blue" />
              </span>
            ) : null}
          </div>
          <FieldError id={`${codeId}-error`} message={error ?? undefined} />
          {mode === "signIn" ? (
            <ConsentNotice
              lead="By signing in, you agree to the"
              links={["privacy", "terms"]}
            />
          ) : null}
          <button
            type="submit"
            disabled={working || finishing}
            className={PRIMARY}
          >
            {finishing ? (
              <span className="flex items-center gap-2">
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  className="ui-pop size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 8.5 6.5 12 13 4.5" />
                </svg>
                Signed in
              </span>
            ) : working && !sendingVia ? (
              "Checking..."
            ) : mode === "link" ? (
              "Confirm"
            ) : (
              "Sign in"
            )}
          </button>
          {slowFinish ? (
            <p
              role="status"
              className="text-center font-grotesk text-[length:max(0.75rem,11px)]"
            >
              Still signing you in, almost there.
            </p>
          ) : null}
          {finishing
            ? createPortal(
                // Holds off taps on the page and shows the same thin bar as
                // page changes, until the page is ready.
                <div
                  aria-hidden
                  className="fixed inset-0 z-[95] cursor-wait bg-onwei-blue/10"
                >
                  <div className="absolute inset-x-0 top-0 h-[max(0.1875rem,2px)] overflow-hidden">
                    <div className="nav-progress h-full w-full bg-onwei-blue" />
                  </div>
                </div>,
                document.body,
              )
            : null}
          {/* WhatsApp didn't arrive: the other way, without going back. */}
          {channel === "WHATSAPP" && options.sms ? (
            <button
              type="button"
              disabled={working || wait > 0}
              onClick={() => sendCode("SMS")}
              className="self-center font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2 disabled:no-underline disabled:opacity-60"
            >
              {sendingVia === "SMS" ? "Sending..." : "Send by SMS instead"}
            </button>
          ) : null}
          <p className="text-center font-grotesk text-[length:max(0.75rem,11px)]">
            {wait > 0 ? (
              `You can ask for a new code in ${wait}s`
            ) : (
              <button
                type="button"
                disabled={working}
                onClick={() => sendCode(channel)}
                className="underline underline-offset-2"
              >
                {sendingVia ? "Sending..." : "Send a new code"}
              </button>
            )}
          </p>
        </form>
      )}
    </div>
  );
}
