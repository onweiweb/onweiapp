import { prisma } from "@onwei/database";
import type { SiteMode } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { emptyAllCarts } from "../commerce/cart";

const SINGLETON_ID = "singleton";
// Read on effectively every request, apps/web/proxy.ts's site-mode gate,
// and every waitlist submission for the phone-validation flag, so a live
// query per request doesn't scale. An admin change on /settings takes up to
// this long to actually take effect for other readers; updateSiteSetting
// below clears it immediately for the process that made the change.
const CACHE_TTL_MS = 15_000;

export interface SiteSettingSummary {
  siteMode: SiteMode;
  launchAt: Date;
  // When everyone else can buy; null hides the line on the waitlist page.
  publicLaunchAt: Date | null;
  showCountdown: boolean;
  allowInternationalPhone: boolean;
  showBlogOnWaitlist: boolean;
  // Shown in apps/web's SiteFooter/WaitlistFooter, null means "don't show
  // this icon" rather than the dead "#" link every one of these used to be.
  instagramUrl: string | null;
  linkedinUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  spotifyUrl: string | null;
  // Contact Us "For more support" block; null hides that line.
  contactAddress: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  // Reviews heading "Chosen by N+ everyday movers"; null shows no number.
  moversCount: number | null;
  // Homepage video, YouTube links (desktop 16:9, mobile 9:16 Short).
  homeVideoDesktopUrl: string | null;
  homeVideoMobileUrl: string | null;
  // Collection "Shop all" video, same rules as the homepage one.
  collectionVideoDesktopUrl: string | null;
  collectionVideoMobileUrl: string | null;
  // Shop all "Find your wei" quiz box.
  showFindYourWei: boolean;
  // Legal details (footer, Contact, Terms); each shows only when filled in.
  companyName: string | null;
  companyCin: string | null;
  registeredAddress: string | null;
  grievanceOfficerName: string | null;
  grievanceOfficerTitle: string | null;
  grievanceOfficerEmail: string | null;
  grievanceOfficerPhone: string | null;
  // Which sign-in codes are switched on (admin Settings > Sign-in codes).
  signInEmail: boolean;
  signInSms: boolean;
  signInWhatsapp: boolean;
  // The pill on picked products ("Onwei loves").
  pickBadgeLabel: string;
}

let cached: { value: SiteSettingSummary; expiresAt: number } | null = null;

function toSummary(row: {
  siteMode: SiteMode;
  launchAt: Date;
  publicLaunchAt: Date | null;
  showCountdown: boolean;
  allowInternationalPhone: boolean;
  showBlogOnWaitlist: boolean;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  spotifyUrl: string | null;
  contactAddress: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  moversCount: number | null;
  homeVideoDesktopUrl: string | null;
  homeVideoMobileUrl: string | null;
  collectionVideoDesktopUrl: string | null;
  collectionVideoMobileUrl: string | null;
  showFindYourWei: boolean;
  companyName: string | null;
  companyCin: string | null;
  registeredAddress: string | null;
  grievanceOfficerName: string | null;
  grievanceOfficerTitle: string | null;
  grievanceOfficerEmail: string | null;
  grievanceOfficerPhone: string | null;
  signInEmail: boolean;
  signInSms: boolean;
  signInWhatsapp: boolean;
  pickBadgeLabel: string;
}): SiteSettingSummary {
  return {
    siteMode: row.siteMode,
    launchAt: row.launchAt,
    publicLaunchAt: row.publicLaunchAt,
    showCountdown: row.showCountdown,
    allowInternationalPhone: row.allowInternationalPhone,
    showBlogOnWaitlist: row.showBlogOnWaitlist,
    instagramUrl: row.instagramUrl,
    linkedinUrl: row.linkedinUrl,
    facebookUrl: row.facebookUrl,
    youtubeUrl: row.youtubeUrl,
    spotifyUrl: row.spotifyUrl,
    contactAddress: row.contactAddress,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    moversCount: row.moversCount,
    homeVideoDesktopUrl: row.homeVideoDesktopUrl,
    homeVideoMobileUrl: row.homeVideoMobileUrl,
    collectionVideoDesktopUrl: row.collectionVideoDesktopUrl,
    collectionVideoMobileUrl: row.collectionVideoMobileUrl,
    showFindYourWei: row.showFindYourWei,
    companyName: row.companyName,
    companyCin: row.companyCin,
    registeredAddress: row.registeredAddress,
    grievanceOfficerName: row.grievanceOfficerName,
    grievanceOfficerTitle: row.grievanceOfficerTitle,
    grievanceOfficerEmail: row.grievanceOfficerEmail,
    grievanceOfficerPhone: row.grievanceOfficerPhone,
    signInEmail: row.signInEmail,
    signInSms: row.signInSms,
    signInWhatsapp: row.signInWhatsapp,
    pickBadgeLabel: row.pickBadgeLabel,
  };
}

/** Drops this process's cached copy, so the next read hits the database.
 * The storefront calls it when admin pings that settings changed. */
export function clearSiteSettingCache(): void {
  cached = null;
}

/**
 * The singleton row is created by packages/database/prisma/seed.ts, so this
 * trusts it exists rather than upserting a fallback on every read.
 */
export async function getSiteSetting(): Promise<SiteSettingSummary> {
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const row = await prisma.siteSetting.findUniqueOrThrow({
    where: { id: SINGLETON_ID },
  });

  const value = toSummary(row);
  cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

export interface UpdateSiteSettingInput {
  siteMode?: SiteMode;
  launchAt?: Date;
  publicLaunchAt?: Date | null;
  showCountdown?: boolean;
  allowInternationalPhone?: boolean;
  showBlogOnWaitlist?: boolean;
  instagramUrl?: string | null;
  linkedinUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  spotifyUrl?: string | null;
  contactAddress?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  moversCount?: number | null;
  homeVideoDesktopUrl?: string | null;
  homeVideoMobileUrl?: string | null;
  collectionVideoDesktopUrl?: string | null;
  collectionVideoMobileUrl?: string | null;
  showFindYourWei?: boolean;
  companyName?: string | null;
  companyCin?: string | null;
  registeredAddress?: string | null;
  grievanceOfficerName?: string | null;
  grievanceOfficerTitle?: string | null;
  grievanceOfficerEmail?: string | null;
  grievanceOfficerPhone?: string | null;
  signInEmail?: boolean;
  signInSms?: boolean;
  signInWhatsapp?: boolean;
  pickBadgeLabel?: string;
}

export async function updateSiteSetting(
  input: UpdateSiteSettingInput,
  actor: AuditActor,
): Promise<SiteSettingSummary> {
  const before = await prisma.siteSetting.findUniqueOrThrow({
    where: { id: SINGLETON_ID },
  });

  // Switching into pre-order mode empties every bag, so nothing bought for
  // the normal shop is carried into pre-orders (owner decision 2026-11-18).
  const enteringPreorders =
    input.siteMode === "PREORDERS" && before.siteMode !== "PREORDERS";

  const row = await prisma.$transaction(async (tx) => {
    const bagLinesRemoved = enteringPreorders ? await emptyAllCarts(tx) : 0;
    const row = await tx.siteSetting.update({
      where: { id: SINGLETON_ID },
      data: {
        siteMode: input.siteMode,
        launchAt: input.launchAt,
        publicLaunchAt: input.publicLaunchAt,
        showCountdown: input.showCountdown,
        allowInternationalPhone: input.allowInternationalPhone,
        showBlogOnWaitlist: input.showBlogOnWaitlist,
        instagramUrl: input.instagramUrl,
        linkedinUrl: input.linkedinUrl,
        facebookUrl: input.facebookUrl,
        youtubeUrl: input.youtubeUrl,
        spotifyUrl: input.spotifyUrl,
        contactAddress: input.contactAddress,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
        moversCount: input.moversCount,
        homeVideoDesktopUrl: input.homeVideoDesktopUrl,
        homeVideoMobileUrl: input.homeVideoMobileUrl,
        collectionVideoDesktopUrl: input.collectionVideoDesktopUrl,
        collectionVideoMobileUrl: input.collectionVideoMobileUrl,
        showFindYourWei: input.showFindYourWei,
        companyName: input.companyName,
        companyCin: input.companyCin,
        registeredAddress: input.registeredAddress,
        grievanceOfficerName: input.grievanceOfficerName,
        grievanceOfficerTitle: input.grievanceOfficerTitle,
        grievanceOfficerEmail: input.grievanceOfficerEmail,
        grievanceOfficerPhone: input.grievanceOfficerPhone,
        signInEmail: input.signInEmail,
        signInSms: input.signInSms,
        signInWhatsapp: input.signInWhatsapp,
        pickBadgeLabel: input.pickBadgeLabel,
        updatedByStaffId: actor.staffUserId,
      },
    });

    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "siteSetting.update",
        entityType: "SiteSetting",
        entityId: row.id,
        beforeState: before,
        afterState: enteringPreorders ? { ...row, bagLinesRemoved } : row,
      },
      tx,
    );
    return row;
  });

  cached = null;

  return toSummary(row);
}
