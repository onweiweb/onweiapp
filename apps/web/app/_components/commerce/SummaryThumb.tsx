import { ProductImage } from "@/_components/ProductImage";

// The small photo on an order summary row (checkout and the order pages),
// with the count on its corner. Clipped in its own box so the badge shows in
// full. A free gift without a photo gets a gift icon instead of "photo
// coming soon".
export function SummaryThumb({
  imageUrl,
  alt,
  quantity,
  isFree = false,
}: {
  imageUrl: string | null;
  alt: string;
  quantity: number;
  isFree?: boolean;
}) {
  return (
    <span className="relative size-14 shrink-0">
      <span className="absolute inset-0 overflow-hidden rounded-[0.75rem] bg-[#f0e9da]">
        {isFree && !imageUrl ? (
          <svg
            viewBox="0 0 24 24"
            className="absolute inset-0 m-auto size-6 text-onwei-blue"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            aria-hidden
          >
            <path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1s3 1 5 1zm0 0c1.5-3 5-3.5 5-1s-3 1-5 1z" />
          </svg>
        ) : (
          <ProductImage
            src={imageUrl ?? undefined}
            alt={alt}
            fill
            sizes="56px"
            className="object-cover"
          />
        )}
      </span>
      <span className="absolute -right-1.5 -top-1.5 z-10 flex size-5 items-center justify-center rounded-full bg-onwei-blue font-grotesk text-[0.625rem] text-onwei-beige">
        {quantity}
      </span>
    </span>
  );
}
