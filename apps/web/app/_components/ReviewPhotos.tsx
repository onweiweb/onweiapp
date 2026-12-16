"use client";

import { useState } from "react";
import Image from "@/_components/ScaledImage";
import dynamic from "next/dynamic";
import { track } from "../../lib/analytics/track";

// The full-screen viewer (and its zoom library) loads only when a photo is
// opened, not with the page (2026-12-16: phones waited on it before taps worked).
const PhotoViewer = dynamic(
  () => import("@/_components/PhotoViewer").then((m) => m.PhotoViewer),
  { ssr: false },
);

const VIDEO = /\.(mp4|webm|mov)(\?|$)/i;

// A review's photo and video thumbnails. Photos open in the full-screen
// PhotoViewer (owner, 2026-12-10), they used to open the file in a new tab.
export function ReviewPhotos({
  urls,
  analyticsSlug,
}: {
  urls: string[];
  /** Product (or collection) the reviews are on, for the zoom event. */
  analyticsSlug: string;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const photos = urls
    .filter((url) => !VIDEO.test(url))
    .map((url) => ({ url, alt: "Photo from this review" }));

  return (
    <div className="flex flex-wrap gap-3">
      {urls.map((url) =>
        VIDEO.test(url) ? (
          <video
            key={url}
            src={url}
            controls
            playsInline
            preload="metadata"
            className="h-[6rem] w-[6rem] rounded-[0.75rem] bg-onwei-blue/10 object-cover"
          />
        ) : (
          <button
            key={url}
            type="button"
            onClick={() => {
              setViewerIndex(photos.findIndex((photo) => photo.url === url));
              track("product_image_zoomed", {
                product_slug: analyticsSlug,
                source: "review",
              });
            }}
            aria-label="Open photo from this review"
            className="relative block h-[6rem] w-[6rem] cursor-zoom-in overflow-hidden rounded-[0.75rem]"
          >
            <Image
              src={url}
              alt="Photo from this review"
              fill
              sizes="96px"
              className="object-cover"
            />
          </button>
        ),
      )}
      {viewerIndex !== null ? (
        <PhotoViewer
          photos={photos}
          startIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </div>
  );
}
