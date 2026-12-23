import type { Attribution, GeoLocation } from "../analytics/attribution";

export interface SubscribeToWaitlistInput {
  fullName: string;
  email: string;
  phone: string;
  // Optional "fridge run" -> "full marathon" engagement slider, 0-100.
  movementFlex?: number;
  source?: string;
  consentVersion: string;
  ipAddress?: string;
  // Where they came from and roughly where they are, all optional.
  attribution?: Partial<Attribution>;
  geo?: Partial<GeoLocation>;
}

export type SubscribeToWaitlistFailureReason =
  | "INVALID_NAME"
  | "INVALID_EMAIL"
  | "INVALID_PHONE"
  | "DUPLICATE_EMAIL"
  | "DUPLICATE_PHONE"
  | "INVITE_ONLY";

export type SubscribeToWaitlistResult =
  | { ok: true; alreadyJoined: true }
  // Normalized values of the new row, so callers (welcome email) need no
  // second lookup.
  | {
      ok: true;
      alreadyJoined: false;
      entryId: string;
      fullName: string;
      email: string;
      /** E.164 */
      phone: string;
      /** Null only if assigning the code failed (admin fills it in later). */
      insiderCode: string | null;
    }
  | { ok: false; reason: SubscribeToWaitlistFailureReason };

export interface WaitlistEntrySummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  movementFlex: number | null;
  source: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  submittedAt: Date;
  unsubscribedAt: Date | null;
  /** Personal Onwei Insider code, null until assigned. */
  insiderCode: string | null;
  codeEmailedAt: Date | null;
  /** Whether they have shared an address for the Insider card. */
  hasCardAddress: boolean;
  /** Their Insider application answers (empty for people who joined without applying). */
  activity: string | null;
  joinReasons: string[];
  sessionPick: string | null;
  gearWish: string | null;
  /** When staff approved the application, null if they joined straight away. */
  reviewedAt: Date | null;
}

/** Insiders > Members filters. Every field is optional; unset means "any". */
export interface WaitlistMemberFilters {
  /** Name, email, phone, Insider code or city. */
  search?: string;
  /** The signup form's slider, in thirds: low 0-33, mid 34-66, high 67-100. */
  fitness?: "low" | "mid" | "high" | "none";
  /** The link's utm_source, as stored ("direct" for none). */
  linkSource?: string;
  /** Whether they shared an address for the Insider card. */
  address?: "yes" | "no";
  /** Whether they still get Insider emails. */
  emails?: "on" | "off";
  /** India dates, YYYY-MM-DD, inclusive. */
  from?: string;
  to?: string;
}

export interface ListWaitlistEntriesInput extends WaitlistMemberFilters {
  /** 1-based page number. */
  page?: number;
  pageSize?: number;
}

export interface ListWaitlistEntriesResult {
  entries: WaitlistEntrySummary[];
  hasNext: boolean;
  /** Serial number of the first entry in `entries`. Counts down by one per row (newest = highest). */
  firstSerial: number;
  /** Everyone matching the search, across all pages. */
  total: number;
}

export interface WaitlistStats {
  total: number;
  active: number;
  unsubscribed: number;
  joinedLast7Days: number;
}
