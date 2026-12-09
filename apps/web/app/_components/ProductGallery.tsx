"use client";

import { useState } from "react";
import { ProductImage } from "@/_components/ProductImage";
import type { ProductImageDTO } from "@onwei/core";

// Figma (frame "PDP_draft 2", node 759:3026 "Img") only specs the static
// layout, 3 thumbnails + 1 large image, with no click/active state
// defined. Clicking a thumbnail swapping it into the main view is standard
// PDP gallery behavior, not literally shown in the file.
export function ProductGallery({
  images,
  productName,
}: {
  images: ProductImageDTO[];
  productName: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = images[selectedIndex] ?? null;
  const thumbnails = images
    .map((image, index) => ({ image, index }))
    .filter(({ index }) => index !== selectedIndex);

  return (
    <div className="flex w-full gap-4 desk:sticky desk:top-28 desk:w-[53.375rem] desk:shrink-0 desk:self-start">
      {thumbnails.length > 0 ? (
        <div className="hidden h-[44.1875rem] w-[12.625rem] flex-col gap-4 desk:flex">
          {thumbnails.map(({ image, index }) => (
            <button
              key={index}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Show image ${index + 1} of ${images.length}`}
              className="relative min-h-0 w-full flex-1 overflow-hidden rounded-[1.25rem] bg-[#f0e9da]"
            >
              <ProductImage
                src={image.url}
                alt={image.altText ?? productName}
                fill
                sizes="202px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
      {/* One photo: no thumbnail strip, so the photo takes its width too. */}
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-[1.875rem] border border-onwei-blue bg-[#f0e9da] desk:h-[44.1875rem] ${thumbnails.length > 0 ? "desk:w-[39.75rem]" : "desk:w-full"}`}
      >
        <ProductImage
          src={selected?.url}
          alt={selected?.altText ?? productName}
          fill
          sizes="((min-width: 768px)) 636px, 100vw"
          className="object-contain p-6 desk:p-4"
        />
      </div>
    </div>
  );
}
