import type { ReviewSource } from "@onwei/database";

export const REVIEW_SOURCE_LABELS: Record<ReviewSource, string> = {
  SITE: "Submitted on site",
  EMAIL: "From email (review link after delivery, or typed in by staff)",
  AMAZON_IMPORT: "Imported from Amazon",
};
