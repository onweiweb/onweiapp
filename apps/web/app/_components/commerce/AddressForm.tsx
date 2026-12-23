"use client";

import type { AddressView } from "@onwei/core";
import { useEffect, useId, useState } from "react";
import { FieldError } from "../FieldError";
import { usePincodeInfo } from "../usePincodePlace";
import {
  ADDRESS_FIELD_ERRORS,
  CHECKOUT_ERRORS,
} from "../../../lib/messages/commerce";

type Field =
  "fullName" | "phone" | "line1" | "line2" | "city" | "state" | "postalCode";

const INPUT =
  "h-12 w-full scroll-mb-48 rounded-full border bg-onwei-white px-5 font-grotesk text-[length:max(0.9375rem,16px)] text-onwei-blue placeholder:text-onwei-blue/50 focus:outline-none focus:shadow-[inset_0_0_0_1px_currentColor] hover:shadow-[inset_0_0_0_1px_currentColor] focus-visible:ring-2 focus-visible:ring-onwei-blue";
const LABEL =
  "font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em]";

function localPhone(e164: string): string {
  const digits = e164.replace(/^\+91/, "");
  return digits.length === 10
    ? `${digits.slice(0, 5)} ${digits.slice(5)}`
    : digits;
}

export interface AddressPrefill {
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
}

/** A quick check as each field is left, before the server's full check. */
function fieldProblem(key: Field, value: string): string | undefined {
  const v = value.trim();
  const ok =
    key === "fullName"
      ? v.length >= 2
      : key === "phone"
        ? /^[6-9]\d{9}$/.test(
            v.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""),
          )
        : key === "line1"
          ? v.length >= 3
          : key === "postalCode"
            ? /^[1-9]\d{5}$/.test(v.replace(/\s/g, ""))
            : key === "city"
              ? v.length >= 2
              : key === "state"
                ? v.length > 0
                : true;
  return ok ? undefined : ADDRESS_FIELD_ERRORS[key];
}

/**
 * Add or edit a delivery address. Saves to the account, then hands it back.
 *
 * Flat, then area, then pincode (owner, 2026-12-23: the usual order of an
 * address), then name and mobile. Pincode, city and state sit together (one
 * row on desktop; on phones state goes under pincode and city): a
 * full pincode fills city and state, which stay editable (owner, 2026-12-23:
 * no extra lines). Only a pincode we can't deliver to gets a message. Each
 * field is checked as it's left.
 */
export function AddressForm({
  states,
  address,
  prefill,
  note,
  defaultName,
  defaultPhone,
  onSaved,
  onCancel,
  submitLabel = "Save address",
  hideSubmit = false,
  saveRef,
}: {
  states: readonly string[];
  address?: AddressView;
  /** Values to start a new address with (e.g. the Insider card address). */
  prefill?: AddressPrefill | null;
  /** A line above the fields explaining where the values came from. */
  note?: string;
  defaultName?: string | null;
  defaultPhone?: string | null;
  onSaved: (address: AddressView) => void;
  onCancel?: () => void;
  submitLabel?: string;
  /** Checkout's pay button saves it instead (one tap to pay). */
  hideSubmit?: boolean;
  /** Set to this form's save, for a button outside the form. */
  saveRef?: { current: (() => Promise<AddressView | null>) | null };
}) {
  const baseId = useId();
  const start = address ?? prefill ?? null;
  const [values, setValues] = useState({
    fullName: start?.fullName ?? defaultName ?? "",
    phone: start?.phone
      ? localPhone(start.phone)
      : defaultPhone
        ? localPhone(defaultPhone)
        : "",
    line1: start?.line1 ?? "",
    line2: start?.line2 ?? "",
    city: start?.city ?? "",
    state: start?.state ?? "",
    postalCode: start?.postalCode ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set(key: Field, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  // A full pincode fills city and state; both stay editable.
  const pin = usePincodeInfo(values.postalCode, (place) =>
    setValues((v) => ({
      ...v,
      city: place.city ?? v.city,
      state:
        place.state && states.includes(place.state) ? place.state : v.state,
    })),
  );

  function check(key: Field) {
    const problem = fieldProblem(key, values[key]);
    if (values[key].trim() || problem === undefined)
      setErrors((e) => ({ ...e, [key]: problem }));
  }

  async function save(): Promise<AddressView | null> {
    setFormError(null);
    const keys: Field[] = [
      "line1",
      "postalCode",
      "city",
      "state",
      "fullName",
      "phone",
    ];
    const found = Object.fromEntries(
      keys
        .map((k) => [k, fieldProblem(k, values[k])] as const)
        .filter(([, problem]) => problem),
    ) as Partial<Record<Field, string>>;
    const first = keys.find((k) => found[k]);
    if (first) {
      setErrors(found);
      document.getElementById(`${baseId}-${first}`)?.focus();
      return null;
    }
    setSaving(true);
    const response = await fetch(
      address
        ? `/api/account/addresses/${address.id}`
        : "/api/account/addresses",
      {
        method: address ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      },
    ).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      address?: AddressView;
      reason?: string;
      fields?: Field[];
    } | null;
    setSaving(false);
    if (data?.ok && data.address) {
      onSaved(data.address);
      return data.address;
    }
    if (data?.fields?.length) {
      setErrors(
        Object.fromEntries(
          data.fields.map((f) => [f, ADDRESS_FIELD_ERRORS[f]]),
        ),
      );
      document.getElementById(`${baseId}-${data.fields[0]}`)?.focus();
      return null;
    }
    setFormError(CHECKOUT_ERRORS.NETWORK!);
    return null;
  }

  useEffect(() => {
    if (saveRef) saveRef.current = save;
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await save();
  }

  function input(
    key: Field,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement>,
    extra = "",
  ) {
    const id = `${baseId}-${key}`;
    const error = errors[key];
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        <input
          id={id}
          value={values[key]}
          onChange={(event) => set(key, event.target.value)}
          onBlur={() => check(key)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${INPUT} ${extra} ${error ? "border-[#b91c1c]" : "border-onwei-blue"}`}
          {...props}
        />
        <FieldError id={`${id}-error`} message={error} />
      </div>
    );
  }

  const stateId = `${baseId}-state`;
  const SMALL = "font-grotesk text-[length:max(0.75rem,11px)] leading-[1.4]";
  // Pincode and city share a row on phones: a little less side padding.
  const ROW = "max-desk:px-4";
  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 text-onwei-blue"
    >
      {note ? (
        <p className="rounded-[0.75rem] bg-onwei-green/60 px-4 py-3 font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.5]">
          {note}
        </p>
      ) : null}
      {input("line1", "Flat, house no., building", {
        autoComplete: "address-line1",
        enterKeyHint: "next",
      })}
      {input("line2", "Area, street, landmark (optional)", {
        autoComplete: "address-line2",
        enterKeyHint: "next",
      })}
      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-2 gap-3 desk:grid-cols-3 desk:gap-4">
          {input(
            "postalCode",
            "Pincode",
            {
              inputMode: "numeric",
              autoComplete: "postal-code",
              maxLength: 6,
              enterKeyHint: "next",
            },
            ROW,
          )}
          {input("city", "City", { autoComplete: "address-level2" }, ROW)}
          <div className="col-span-2 flex min-w-0 flex-col gap-1.5 desk:col-span-1">
            <label htmlFor={stateId} className={LABEL}>
              State
            </label>
            <select
              id={stateId}
              value={values.state}
              onChange={(event) => set("state", event.target.value)}
              onBlur={() => check("state")}
              autoComplete="address-level1"
              aria-invalid={Boolean(errors.state)}
              className={`${INPUT} ${ROW} appearance-none truncate ${errors.state ? "border-[#b91c1c]" : "border-onwei-blue"}`}
            >
              <option value="">Select</option>
              {states.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
            <FieldError id={`${stateId}-error`} message={errors.state} />
          </div>
        </div>
        {pin.status === "known" && !pin.deliverable ? (
          <p role="alert" className={`${SMALL} text-[#b91c1c]`}>
            We don&apos;t deliver to this pincode yet.
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-4 desk:grid-cols-2">
        {input("fullName", "Full name", {
          autoComplete: "name",
          enterKeyHint: "next",
        })}
        {input("phone", "Mobile number", {
          type: "tel",
          inputMode: "numeric",
          autoComplete: "tel-national",
          placeholder: "98765 43210",
          enterKeyHint: "done",
        })}
      </div>
      {formError ? (
        <p
          role="alert"
          className="font-grotesk text-[length:max(0.8125rem,11px)] text-[#b91c1c]"
        >
          {formError}
        </p>
      ) : null}
      {hideSubmit && !onCancel ? null : (
        <div className="flex flex-wrap gap-3">
          {hideSubmit ? null : (
            <button
              type="submit"
              disabled={saving}
              className="flex h-12 items-center justify-center rounded-full bg-onwei-blue px-8 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige disabled:opacity-60"
            >
              {saving ? "Saving..." : submitLabel}
            </button>
          )}
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="flex h-12 items-center justify-center rounded-full border border-onwei-blue px-8 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em]"
            >
              Cancel
            </button>
          ) : null}
        </div>
      )}
    </form>
  );
}
