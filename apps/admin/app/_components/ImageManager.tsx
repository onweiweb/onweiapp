"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IMAGE_PRESETS, UPLOAD_HELP, uploadImage } from "../_lib/imageUpload";
import { SafeImage } from "./SafeImage";
import { useConfirm, useToast } from "./ui";

interface ProductImage {
  id: string;
  url: string;
  isPlaceholder: boolean;
}

export function ImageManager({
  productId,
  images,
}: {
  productId: string;
  images: ProductImage[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [makingMain, setMakingMain] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) await uploadFile(file);
  }

  async function uploadFile(file: File) {
    setError(null);
    setUploading(true);

    try {
      const result = await uploadImage(
        `/api/products/${productId}/images`,
        file,
        IMAGE_PRESETS.catalog,
      );
      if (!result.ok) {
        setError(result.error);
      } else {
        router.refresh();
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function makeMain(imageId: string) {
    setMakingMain(imageId);
    const response = await fetch(
      `/api/products/${productId}/images/${imageId}`,
      { method: "PATCH" },
    ).catch(() => null);
    setMakingMain(null);
    if (!response?.ok) {
      toast("Couldn't change the main photo. Try again.", "error");
      return;
    }
    toast("Main photo changed. Shoppers see it within a minute.");
    router.refresh();
  }

  async function handleRemove(imageId: string) {
    const ok = await confirm({
      title: "Remove image?",
      message:
        'This photo will be removed from the product. If it was the only one, shoppers see a "photo coming soon" tile instead.',
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/products/${productId}/images/${imageId}`, {
      method: "DELETE",
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {images.length === 0 ? (
        <p className="text-sm text-onwei-blue/70">
          No photos yet. The main photo is the one shoppers see first on the
          product page, and on product cards, in the bag and in search.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {images.map((image, index) => (
            <div key={image.id} className="flex flex-col gap-2">
              <div className="relative aspect-square overflow-hidden rounded-[16px] border border-onwei-blue/10 bg-onwei-white">
                <SafeImage url={image.url} className="h-full w-full" />
                {index === 0 ? (
                  <span className="absolute left-2 top-2 rounded-[30px] bg-onwei-green px-2 py-0.5 text-[0.6875rem] font-medium uppercase text-onwei-blue">
                    Main
                  </span>
                ) : null}
                {image.isPlaceholder ? (
                  <span className="absolute inset-x-0 bottom-0 bg-onwei-blue/70 px-1 py-1 text-center text-[0.6875rem] text-onwei-white">
                    Placeholder
                  </span>
                ) : null}
              </div>
              {/* Always shown (not on hover), so it works on phones too. */}
              <div className="flex flex-wrap gap-1.5">
                {index > 0 ? (
                  <button
                    type="button"
                    disabled={makingMain !== null}
                    onClick={() => void makeMain(image.id)}
                    className="rounded-[30px] bg-onwei-blue px-2.5 py-1 text-[0.6875rem] uppercase text-onwei-white disabled:opacity-60"
                  >
                    {makingMain === image.id ? "Saving..." : "Make main"}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleRemove(image.id)}
                  className="rounded-[30px] border border-onwei-blue/30 px-2.5 py-1 text-[0.6875rem] uppercase text-onwei-blue"
                  aria-label="Remove image"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void uploadFile(file);
        }}
        className={`flex w-full max-w-xl cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed px-4 py-8 text-center text-onwei-blue transition-colors ${
          dragging
            ? "border-onwei-purple bg-onwei-purple/10"
            : "border-onwei-blue/30 hover:border-onwei-purple"
        }`}
      >
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 16V4m0 0L7 9m5-5 5 5" />
          <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
        <span className="text-sm font-medium">
          {uploading ? "Uploading..." : "Click to upload or drag a photo here"}
        </span>
        <span className="text-xs text-onwei-blue/70">
          JPEG, PNG or WebP. {UPLOAD_HELP}
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleUpload}
          disabled={uploading}
          className="sr-only"
        />
      </label>
      {error ? <p className="text-sm text-onwei-black">{error}</p> : null}
    </div>
  );
}
