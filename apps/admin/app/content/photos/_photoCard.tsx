"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IMAGE_PRESETS,
  UPLOAD_HELP,
  uploadImage,
} from "../../_lib/imageUpload";
import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminInput,
  AdminSelect,
  Field,
  FormBar,
  useConfirm,
  useToast,
} from "../../_components/ui";
import { SafeImage } from "../../_components/SafeImage";

type Focus = "CENTER" | "TOP" | "BOTTOM" | "LEFT" | "RIGHT";

const FOCUS_LABELS: Record<Focus, string> = {
  CENTER: "Middle",
  TOP: "Top",
  BOTTOM: "Bottom",
  LEFT: "Left side",
  RIGHT: "Right side",
};

export interface SitePhotoSlotView {
  key: string;
  label: string;
  where: string;
  size: string;
  hasMobile: boolean;
  defaultAlt: string;
  defaultFocus: Focus;
  originalUrl: string;
}

export interface SitePhotoCurrent {
  imageUrl: string;
  mobileImageUrl: string | null;
  altText: string | null;
  focus: Focus;
  updatedAt: string;
}

async function send(
  url: string,
  method: "PATCH" | "DELETE",
  body?: unknown,
): Promise<{ ok: boolean; error?: string }> {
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

/** One storefront photo: replace it, describe it, choose its focus, or go back to the original. */
export function SitePhotoCard({
  slot,
  current,
  canManage,
}: {
  slot: SitePhotoSlotView;
  current: SitePhotoCurrent | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const mainInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | "main" | "phone" | "save">(null);
  const initial = {
    altText: current?.altText ?? "",
    focus: current?.focus ?? slot.defaultFocus,
  };
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const dirty = JSON.stringify(values) !== baseline;
  const base = `/api/content/site-photos/${encodeURIComponent(slot.key)}`;

  async function upload(file: File, version: "main" | "phone") {
    setBusy(version);
    const result = await uploadImage(
      `${base}/upload`,
      file,
      IMAGE_PRESETS.catalog,
      { version },
    );
    setBusy(null);
    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(
      version === "phone"
        ? "Phone photo saved. The site updates in a few seconds."
        : "Photo saved. The site updates in a few seconds.",
      "success",
    );
    router.refresh();
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("save");
    const result = await send(base, "PATCH", {
      altText: values.altText.trim() || null,
      focus: values.focus,
    });
    setBusy(null);
    if (!result.ok) {
      toast(result.error ?? "That didn't save. Try again.", "error");
      return;
    }
    setBaseline(JSON.stringify(values));
    toast("Saved. The site updates in a few seconds.", "success");
    router.refresh();
  }

  async function removePhone() {
    const ok = await confirm({
      title: "Remove the phone photo?",
      message: "Phones will show the main photo instead.",
      confirmLabel: "Remove",
    });
    if (!ok) return;
    const result = await send(base, "PATCH", { mobileImageUrl: null });
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast("Phone photo removed.", "success");
    router.refresh();
  }

  async function reset() {
    const ok = await confirm({
      title: "Go back to the original photo?",
      message:
        "The photo you uploaded comes off the site and the original shows again. You can upload a new one any time.",
      confirmLabel: "Use the original",
    });
    if (!ok) return;
    const result = await send(base, "DELETE");
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast("The original photo is back.", "success");
    router.refresh();
  }

  const shown = current?.imageUrl ?? slot.originalUrl;
  const disabled = !canManage || busy !== null;

  return (
    <AdminCard className="flex flex-col gap-4">
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title={slot.label}
          description={slot.where}
          dirty={dirty && current !== null}
          saving={busy === "save"}
          canSave={canManage && current !== null}
        />
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex flex-col items-start gap-1.5">
            <SafeImage
              url={shown}
              className="h-40 w-40 rounded-lg border border-onwei-blue/15"
            />
            <AdminBadge tone={current ? "active" : "pending"}>
              {current ? "Your photo" : "Original"}
            </AdminBadge>
          </div>
          {slot.hasMobile ? (
            <div className="flex flex-col gap-1.5">
              <SafeImage
                url={current?.mobileImageUrl ?? shown}
                className="h-40 w-24 rounded-lg border border-onwei-blue/15"
              />
              <span className="text-xs text-onwei-blue/70">
                {current?.mobileImageUrl ? "Phone photo" : "Phones: same photo"}
              </span>
            </div>
          ) : null}
          <div className="flex min-w-[12rem] flex-1 flex-col gap-2 text-sm text-onwei-blue/80">
            <p>
              <span className="font-medium text-onwei-blue">Best size: </span>
              {slot.size}
            </p>
            <p className="text-xs text-onwei-blue/60">{UPLOAD_HELP}</p>
            {canManage ? (
              <div className="flex flex-wrap gap-2">
                <AdminButton
                  type="button"
                  disabled={disabled}
                  onClick={() => mainInput.current?.click()}
                >
                  {busy === "main" ? "Uploading..." : "Replace photo"}
                </AdminButton>
                {slot.hasMobile && current ? (
                  <AdminButton
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => phoneInput.current?.click()}
                  >
                    {busy === "phone"
                      ? "Uploading..."
                      : current.mobileImageUrl
                        ? "Replace phone photo"
                        : "Add a phone photo"}
                  </AdminButton>
                ) : null}
                {slot.hasMobile && current?.mobileImageUrl ? (
                  <AdminButton
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    onClick={removePhone}
                  >
                    Remove phone photo
                  </AdminButton>
                ) : null}
                {current ? (
                  <AdminButton
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    onClick={reset}
                  >
                    Back to original
                  </AdminButton>
                ) : null}
              </div>
            ) : null}
            {slot.hasMobile && !current ? (
              <p className="text-xs text-onwei-blue/60">
                After you upload a photo you can add a separate one for phones,
                which show this spot in a different shape.
              </p>
            ) : null}
          </div>
        </div>
        <input
          ref={mainInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file, "main");
          }}
        />
        <input
          ref={phoneInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file, "phone");
          }}
        />
        {current ? (
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <Field
              label="Description for screen readers"
              hint={`What the photo shows, in a few words. Left empty, the site uses: “${slot.defaultAlt || "no description (decorative)"}”.`}
            >
              <AdminInput
                value={values.altText}
                maxLength={200}
                onChange={(e) =>
                  setValues((v) => ({ ...v, altText: e.target.value }))
                }
                disabled={disabled}
              />
            </Field>
            <Field
              label="Keep in view"
              hint="Which part stays visible when the photo is cropped to fit."
            >
              <AdminSelect
                value={values.focus}
                onChange={(e) =>
                  setValues((v) => ({ ...v, focus: e.target.value as Focus }))
                }
                disabled={disabled}
              >
                {(Object.keys(FOCUS_LABELS) as Focus[]).map((focus) => (
                  <option key={focus} value={focus}>
                    {FOCUS_LABELS[focus]}
                  </option>
                ))}
              </AdminSelect>
            </Field>
          </div>
        ) : null}
      </form>
    </AdminCard>
  );
}
