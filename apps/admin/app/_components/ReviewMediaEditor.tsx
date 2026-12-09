"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  IMAGE_PRESETS,
  readUploadResponse,
  uploadImage,
} from "../_lib/imageUpload";
import { useConfirm, useToast } from "./ui";

const isVideo = (url: string) => /\.(mp4|webm|mov)(\?|$)/i.test(url);

/** Photos and short videos on one review, shown under it on the product page. */
export function ReviewMediaEditor({
  reviewId,
  mediaUrls,
}: {
  reviewId: string;
  mediaUrls: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const url = `/api/reviews/${reviewId}/media`;

  async function add(file: File) {
    setBusy(true);
    const result = file.type.startsWith("video/")
      ? await (async () => {
          const form = new FormData();
          form.set("file", file);
          const response = await fetch(url, {
            method: "POST",
            body: form,
          }).catch(() => null);
          return readUploadResponse(response);
        })()
      : await uploadImage(url, file, IMAGE_PRESETS.catalog);
    setBusy(false);
    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast("Added to the review.", "success");
    router.refresh();
  }

  async function remove(mediaUrl: string) {
    const ok = await confirm({
      title: "Take this off the review?",
      message: "It stops showing on the product page.",
      confirmLabel: "Remove",
    });
    if (!ok) return;
    setBusy(true);
    const response = await fetch(url, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: mediaUrl }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    setBusy(false);
    if (!data?.ok) {
      toast(data?.error ?? "That didn't work. Try again.", "error");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {mediaUrls.map((mediaUrl) => (
        <div key={mediaUrl} className="relative">
          {isVideo(mediaUrl) ? (
            <video
              src={mediaUrl}
              className="size-12 rounded-md object-cover"
              muted
              preload="metadata"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaUrl}
              alt=""
              className="size-12 rounded-md object-cover"
            />
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove(mediaUrl)}
            aria-label="Remove"
            className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-onwei-blue text-xs text-onwei-white"
          >
            ×
          </button>
        </div>
      ))}
      {mediaUrls.length < 6 ? (
        <label className="cursor-pointer text-xs underline">
          {busy ? "Uploading..." : "+ Photo or video"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void add(file);
            }}
          />
        </label>
      ) : null}
    </div>
  );
}
