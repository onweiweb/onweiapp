"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IMAGE_PRESETS, UPLOAD_HELP, uploadImage } from "../_lib/imageUpload";
import { AdminButton, AdminInput, Field, useConfirm, useToast } from "./ui";

export interface InstagramPhotoRow {
  id: string;
  imageUrl: string;
  altText: string | null;
}

/**
 * The Instagram strip on the site (every photo opens the Instagram page).
 * Upload photos, put them in order, remove them. Owner 2026-12-10: upload
 * instead of pasting image links.
 */
export function InstagramPhotosEditor({
  items,
}: {
  items: InstagramPhotoRow[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [altText, setAltText] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    const result = await uploadImage(
      "/api/content/instagram-photos/upload",
      file,
      IMAGE_PRESETS.catalog,
      { altText },
    );
    setBusy(false);
    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    setAltText("");
    toast("Photo added to the end of the strip.", "success");
    router.refresh();
  }

  async function move(index: number, direction: -1 | 1) {
    const other = items[index + direction];
    const item = items[index];
    if (!other || !item) return;
    setBusy(true);
    // Write every photo's position once, so the order is exact.
    const order = items.map((i) => i.id);
    order[index] = other.id;
    order[index + direction] = item.id;
    await Promise.all(
      order.map((id, position) =>
        fetch(`/api/content/instagram-photos/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: position }),
        }).catch(() => null),
      ),
    );
    setBusy(false);
    router.refresh();
  }

  async function remove(id: string) {
    const ok = await confirm({
      title: "Remove this photo from the strip?",
      message: "It stops showing on the site.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    await fetch(`/api/content/instagram-photos/${id}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((item, index) => (
            <li key={item.id} className="flex flex-col gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.imageUrl}
                alt={item.altText ?? ""}
                className="aspect-[3/4] w-full rounded-xl bg-onwei-beige object-cover"
              />
              <p className="truncate text-xs text-onwei-blue/70">
                {index + 1}. {item.altText || "No description"}
              </p>
              <div className="flex flex-wrap gap-1">
                <AdminButton
                  type="button"
                  variant="secondary"
                  className="!px-3 !py-1 text-xs"
                  disabled={busy || index === 0}
                  onClick={() => void move(index, -1)}
                  aria-label="Move earlier"
                >
                  ←
                </AdminButton>
                <AdminButton
                  type="button"
                  variant="secondary"
                  className="!px-3 !py-1 text-xs"
                  disabled={busy || index === items.length - 1}
                  onClick={() => void move(index, 1)}
                  aria-label="Move later"
                >
                  →
                </AdminButton>
                <AdminButton
                  type="button"
                  variant="danger"
                  className="!px-3 !py-1 text-xs"
                  disabled={busy}
                  onClick={() => void remove(item.id)}
                >
                  Remove
                </AdminButton>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-onwei-blue/70">
          No photos yet. Upload a few of your best Instagram posts.
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-onwei-blue/15 p-4 sm:max-w-xl">
        <p className="text-sm font-medium">Add a photo</p>
        <Field
          label="What the photo shows"
          hint="Optional, read out to people using screen readers, e.g. Two players at the net."
        >
          <AdminInput
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            maxLength={200}
          />
        </Field>
        <label className="w-fit cursor-pointer rounded-full bg-onwei-blue px-5 py-2 text-sm text-onwei-white">
          {busy ? "Uploading..." : "Choose photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        <p className="text-xs text-onwei-blue/70">{UPLOAD_HELP}</p>
      </div>
    </div>
  );
}
