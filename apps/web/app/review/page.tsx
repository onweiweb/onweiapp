import type { Metadata } from "next";
import Link from "next/link";
import { getReviewLink } from "@onwei/core";
import { ProductImage } from "@/_components/ProductImage";
import { CheckoutShell } from "../checkout/_components/CheckoutShell";
import { Card } from "../checkout/_components/parts";
import { reviewLinkSecret } from "../../lib/reviewLinkSecret";
import { OrderReviewForm } from "./OrderReviewForm";

export const metadata: Metadata = {
  title: "Write a review",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// The review page from the "how's it going?" email (owner, 2026-12-10). No
// Figma frame; built in the checkout style like the account pages.
export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; rating?: string }>;
}) {
  const { t, rating } = await searchParams;
  const secret = reviewLinkSecret();
  const link = t && secret ? await getReviewLink(t, secret) : null;
  const start = Number(rating);

  return (
    <CheckoutShell header="site" wide={false}>
      <div className="mx-auto flex w-full max-w-[36rem] flex-col gap-6">
        {!link ? (
          <Card className="flex flex-col items-start gap-3">
            <h1 className="font-display text-[length:max(1.75rem,22px)] font-bold uppercase leading-none">
              This link doesn&apos;t work
            </h1>
            <p className="font-grotesk leading-[1.6]">
              It may have been copied only in part. Open it again from the
              email, or write to us and we&apos;ll help.
            </p>
            <Link href="/" className="font-grotesk underline">
              Go to the homepage
            </Link>
          </Card>
        ) : link.alreadyReviewed ? (
          <Card className="flex flex-col items-start gap-3">
            <h1 className="font-display text-[length:max(1.75rem,22px)] font-bold uppercase leading-none">
              Thanks, you&apos;ve reviewed this one
            </h1>
            <p className="font-grotesk leading-[1.6]">
              We&apos;ve got your review of {link.productName}. It shows on the
              site once our team has had a look.
            </p>
          </Card>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <span className="relative size-20 shrink-0 overflow-hidden rounded-[1rem] bg-[#f0e9da]">
                <ProductImage
                  src={link.imageUrl ?? undefined}
                  alt={link.productName}
                  fill
                  sizes="80px"
                  className="object-contain p-1"
                />
              </span>
              <div>
                <p className="font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.06em]">
                  Your review
                </p>
                <h1 className="font-display text-[length:max(1.5rem,20px)] font-bold uppercase leading-tight">
                  {link.productName}
                </h1>
              </div>
            </div>
            <Card>
              <OrderReviewForm
                token={t!}
                initialRating={
                  Number.isInteger(start) && start >= 1 && start <= 5
                    ? start
                    : 0
                }
                initialName={link.firstName}
              />
            </Card>
          </>
        )}
      </div>
    </CheckoutShell>
  );
}
