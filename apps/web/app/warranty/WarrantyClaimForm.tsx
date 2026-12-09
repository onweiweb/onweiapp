"use client";

import { uploadPresigned } from "@vercel/blob/client";
import { useId, useState } from "react";
import { FieldError, INVALID_BORDER } from "@/_components/FieldError";
import { MESSAGE_INPUT, PILL_INPUT } from "@/_components/formStyles";
import { HoneypotInput } from "@/_components/HoneypotInput";
import { HONEYPOT_FIELD } from "../../lib/honeypot";
import { useFormTracking } from "../../lib/analytics/useFormTracking";

type Field =
  | "fullName"
  | "email"
  | "phone"
  | "productId"
  | "orderNumber"
  | "issue"
  | "media";
const TRACKED_FIELDS = [
  "fullName",
  "email",
  "phone",
  "productId",
  "orderNumber",
  "issue",
] as const;
const MAX_FILES = 5;
const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT =
  "image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm";

const TEXT_FIELDS: {
  name: "fullName" | "email" | "phone";
  label: string;
  type?: string;
  autoComplete?: string;
}[] = [
  { name: "fullName", label: "Name", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
];

interface Uploaded {
  name: string;
  url: string;
}

// Warranty claim form under the policy on /warranty (owner, 2026-12-10).
// Same field styles as Contact Us. Photos and videos upload straight to
// storage first (phone videos are too big to send with the form), then the
// form sends their links. Checks come from validateWarrantyInput in core.
export function WarrantyClaimForm({
  products,
}: {
  products: { id: string; name: string }[];
}) {
  const tracking = useFormTracking("warranty", TRACKED_FIELDS);
  const baseId = useId();
  const empty = {
    fullName: "",
    email: "",
    phone: "",
    productId: "",
    orderNumber: "",
    issue: "",
  };
  const [values, setValues] = useState(empty);
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(0);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [notice, setNotice] = useState<string | null>(null);

  function update(field: keyof typeof empty, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field])
      setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list).slice(0, MAX_FILES - files.length);
    setErrors((current) => ({ ...current, media: undefined }));
    for (const file of picked) {
      if (file.size > MAX_BYTES) {
        setErrors((current) => ({
          ...current,
          media: `${file.name} is over 50MB. Try a shorter clip.`,
        }));
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
        const blob = await uploadPresigned(`warranty/${safe || "file"}`, file, {
          access: "public",
          handleUploadUrl: "/api/warranty/upload",
        });
        setFiles((current) => [...current, { name: file.name, url: blob.url }]);
      } catch {
        setErrors((current) => ({
          ...current,
          media: `${file.name} didn't upload. Check your connection and try again.`,
        }));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading > 0) return;
    const honeypot = new FormData(event.currentTarget).get(HONEYPOT_FIELD);
    tracking.submitAttempt();
    setStatus("sending");
    setNotice(null);
    const response = await fetch("/api/warranty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        mediaUrls: files.map((f) => f.url),
        [HONEYPOT_FIELD]: honeypot || undefined,
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      reason?: string;
      errors?: Partial<Record<Field, string>>;
    } | null;

    if (data?.ok) {
      tracking.submitSuccess();
      setStatus("sent");
      setValues(empty);
      setFiles([]);
      return;
    }
    setStatus("idle");
    if (data?.errors) {
      setErrors(data.errors);
      tracking.submitFailed("INVALID");
      return;
    }
    tracking.submitFailed(data?.reason ?? "NETWORK");
    setNotice(
      data?.reason === "RATE_LIMITED"
        ? "You've sent a few claims already. Give it a few minutes and try again."
        : "That didn't send. Check your connection and try again.",
    );
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex flex-col gap-3 text-onwei-blue">
        <p className="font-display text-[length:max(1.5rem,20px)] font-bold uppercase leading-none">
          Claim received.
        </p>
        <p className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.4]">
          Thanks for letting us know. Our team will look at it and get back to
          you on the email you gave us.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="w-fit font-grotesk text-[length:max(0.8125rem,11px)] underline underline-offset-4"
        >
          Send another claim
        </button>
      </div>
    );
  }

  const fieldId = (name: string) => `${baseId}-${name}`;
  const label =
    "font-grotesk text-[length:max(0.8125rem,11px)] font-medium uppercase text-onwei-blue";

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="relative flex w-full flex-col gap-4"
    >
      <HoneypotInput />
      {TEXT_FIELDS.map((field) => (
        <TextField
          key={field.name}
          id={fieldId(field.name)}
          label={field.label}
          type={field.type}
          autoComplete={field.autoComplete}
          value={values[field.name]}
          error={errors[field.name]}
          onChange={(value) => update(field.name, value)}
          onFocus={() => tracking.focus(field.name)}
          onBlur={() =>
            tracking.blur(field.name, values[field.name].trim().length > 0)
          }
        />
      ))}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={fieldId("productId")} className={label}>
          Product
        </label>
        <select
          id={fieldId("productId")}
          value={values.productId}
          onChange={(event) => update("productId", event.target.value)}
          onFocus={() => tracking.focus("productId")}
          onBlur={() => tracking.blur("productId", values.productId !== "")}
          aria-invalid={Boolean(errors.productId)}
          aria-describedby={
            errors.productId ? `${fieldId("productId")}-error` : undefined
          }
          className={`${errors.productId ? INVALID_BORDER : ""} ${PILL_INPUT}`}
        >
          <option value="">Pick the product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
        <FieldError
          id={`${fieldId("productId")}-error`}
          message={errors.productId}
        />
      </div>

      <TextField
        id={fieldId("orderNumber")}
        label="Order ID"
        placeholder="e.g. ONW1234"
        value={values.orderNumber}
        error={errors.orderNumber}
        onChange={(value) => update("orderNumber", value)}
        onFocus={() => tracking.focus("orderNumber")}
        onBlur={() =>
          tracking.blur("orderNumber", values.orderNumber.trim().length > 0)
        }
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={fieldId("issue")} className={label}>
          Describe the issue (optional)
        </label>
        <textarea
          id={fieldId("issue")}
          value={values.issue}
          maxLength={3000}
          onChange={(event) => update("issue", event.target.value)}
          onFocus={() => tracking.focus("issue")}
          onBlur={() => tracking.blur("issue", values.issue.trim().length > 0)}
          aria-invalid={Boolean(errors.issue)}
          className={`${errors.issue ? INVALID_BORDER : ""} ${MESSAGE_INPUT}`}
        />
        <FieldError id={`${fieldId("issue")}-error`} message={errors.issue} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={fieldId("media")} className={label}>
          Product photo or video (optional)
        </label>
        <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue/70">
          Up to {MAX_FILES} files, 50MB each.
        </p>
        {files.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {files.map((file) => (
              <li
                key={file.url}
                className="flex items-center justify-between gap-3 font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue"
              >
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setFiles((current) =>
                      current.filter((f) => f.url !== file.url),
                    )
                  }
                  className="shrink-0 underline underline-offset-4"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {files.length < MAX_FILES ? (
          <input
            id={fieldId("media")}
            type="file"
            accept={ACCEPT}
            multiple
            onChange={(event) => {
              void addFiles(event.target.files);
              event.target.value = "";
            }}
            className="font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue file:mr-3 file:rounded-full file:border file:border-onwei-blue file:bg-transparent file:px-4 file:py-2 file:font-grotesk file:uppercase file:text-onwei-blue"
          />
        ) : null}
        {uploading > 0 ? (
          <p
            role="status"
            className="font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue"
          >
            Uploading...
          </p>
        ) : null}
        <FieldError id={`${fieldId("media")}-error`} message={errors.media} />
      </div>

      <button
        type="submit"
        disabled={status === "sending" || uploading > 0}
        className="flex w-full items-center justify-center rounded-[1.875rem] bg-onwei-blue px-6 py-3 font-grotesk text-label uppercase leading-none text-onwei-beige disabled:opacity-70"
      >
        {status === "sending" ? "sending..." : "send my claim"}
      </button>
      {notice ? (
        <p
          role="alert"
          className="font-grotesk text-[length:max(0.8125rem,11px)] font-medium text-[#b91c1c]"
        >
          {notice}
        </p>
      ) : null}
    </form>
  );
}

function TextField({
  id,
  label,
  type = "text",
  autoComplete,
  placeholder,
  value,
  error,
  onChange,
  onFocus,
  onBlur,
}: {
  id: string;
  label: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="font-grotesk text-[length:max(0.8125rem,11px)] font-medium uppercase text-onwei-blue"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${error ? INVALID_BORDER : ""} ${PILL_INPUT} normal-case`}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
