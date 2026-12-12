import type { FeatureChip, RatingBar } from "./productPageText";
export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface ProductImageDTO {
  url: string;
  altText: string | null;
  isPlaceholder: boolean;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  image: ProductImageDTO | null;
  priceRangeMinorUnits: { min: number; max: number };
  /** Paise: the MRP when today's price is lower (struck through). */
  mrpMinorUnits?: number | null;
  inStock: boolean;
  // null when the product has no approved reviews yet, the card shows no
  // rating row at all rather than a fake/invented count.
  reviewSummary: ReviewSummary | null;
  // Short curated tags the card shows under the name (Figma 380:1672).
  highlightTags: string[];
  /** "Onwei loves" pill on the photo. */
  onweiLoves?: boolean;
  /** The pill's words when it shows (set by withShopPrices), else null. */
  badge?: string | null;
}

export interface ProductVariantDTO {
  id: string;
  sku: string;
  // Seed data controls the shape of the underlying JSON, cast at the query
  // boundary, not validated here.
  attributes: Record<string, string>;
  priceMinorUnits: number;
  compareAtPriceMinorUnits: number | null;
  inStock: boolean;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: CategorySummary;
  images: ProductImageDTO[];
  variants: ProductVariantDTO[];
  specs: ProductSpec[];
  whoThisIsFor: string | null;
  careInstructions: string | null;
  /** Score bars (e.g. Grip, Cushion). Empty hides the section. */
  ratings: RatingBar[];
  /** Small note under the score bars. */
  ratingNote: string | null;
  /** E-Commerce Rules: e.g. "India", shown under Material and specs. */
  countryOfOrigin: string | null;
  /** Pre-order line under the buttons; null uses the default. */
  preorderNote: string | null;
  /** Shipping and returns text; null uses the default. */
  shippingText: string | null;
  /** The trust strip of this product's category (empty points hide it). */
  trust: { heading: string | null; points: string[] };
  /** This product's rows in the comparison table. */
  compareRows: { label: string; value: string }[];
  highlightTags: string[];
  /** "Onwei loves" pill on the photo. */
  onweiLoves: boolean;
  /** One line under the name. */
  subtitle: string | null;
  featureChips: FeatureChip[];
  /** Short warranty line; links to the Warranty page. */
  warrantyText: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface ReviewListItem {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  authorDisplay: string | null;
  submittedAt: Date;
  /** Show the "Verified" label: staff-entered and imported reviews, or a
   * site review whose email matched a delivered order for the product. */
  verified: boolean;
  /** The product it's about; null for brand reviews. */
  productId?: string | null;
  /** Photos and videos staff added to the review. */
  mediaUrls?: string[];
}

export interface ReviewSummary {
  average: number;
  count: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

/** One column of the PDP comparison table, lighter than `ProductDetail`,
 * just what the table needs to render a sibling product's specs. */
export interface ComparisonProduct {
  slug: string;
  name: string;
  priceMinorUnits: number;
  imageUrl: string | null;
  specs: ProductSpec[];
  /** Paise: the MRP when the price shown is lower. */
  mrpMinorUnits?: number | null;
  /** The rows written for the comparison table; when set, used instead of specs. */
  compareRows?: { label: string; value: string }[];
}

export interface ValuePropItem {
  illustration: string;
  width: number;
  height: number;
  title: string;
  body: string;
}

export interface InstagramPhotoItem {
  url: string;
  altText: string | null;
}

/** Card-sized shape for the homepage's "From the Playbook" section, no
 * bodyHtml, that's only needed once you're actually on the article. */
export interface ArticleListItem {
  slug: string;
  title: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  publishedAt: Date | null;
}

export interface ArticleDetail extends ArticleListItem {
  bodyHtml: string;
  updatedAt: Date;
}
