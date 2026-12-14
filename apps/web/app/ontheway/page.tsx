import Image from "@/_components/ScaledImage";
import { getEffectiveJoinMode, getSiteSetting } from "@onwei/core";
import { WaitlistHeader } from "@/_components/WaitlistHeader";
import { WaitlistCountdown } from "@/_components/WaitlistCountdown";
import {
  WaitlistCardScroll,
  WaitlistCards,
} from "@/_components/WaitlistCardScroll";
import {
  InsidersJoinForm,
  InsidersJoinSection,
} from "@/_components/InsidersJoinSection";
import { WaitlistFooter } from "@/_components/WaitlistFooter";
import { WaitlistBlogSection } from "@/_components/WaitlistBlogSection";
import { cachedListPublishedArticles as listPublishedArticles } from "../../lib/cachedCatalog";

// This page reads launchAt via Prisma, not `fetch`, so Next's automatic
// static/dynamic detection has no signal that it depends on data that
// changes, without this, it gets fully static-generated once and never
// re-rendered, so an admin changing the countdown target on /settings would
// never show up here short of a redeploy. Revalidating every 30s keeps most
// of the caching benefit (not a live DB hit per request) while keeping that
// window roughly in line with getSiteSetting()'s own ~15s in-process cache.
// Hourly safety net only: every admin save refreshes this page at once
// (CONTENT_PAGES in app/api/revalidate/route.ts). No prices or stock here.
export const revalidate = 3600;

// Figma "Coming Soon" screens: draft 3 (web, node 945:4238) and draft 4
// (mobile, node 945:4388). Server component, only the countdown, the
// card-scroll section, and the form are client islands (see each
// component's own file); everything else here ships with zero client JS.
/** "10th Dec" with a raised "th", in India time. */
function DayMonth({ date }: { date: Date }) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 0);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ??
        "th");
  return (
    <span className="whitespace-nowrap">
      {day}
      <sup className="relative top-[-0.15em] align-super text-[0.55em] normal-case">
        {suffix}
      </sup>{" "}
      {month}
    </span>
  );
}

export default async function WaitlistPage() {
  const {
    launchAt,
    publicLaunchAt,
    showCountdown,
    instagramUrl,
    youtubeUrl,
    spotifyUrl,
    showBlogOnWaitlist,
  } = await getSiteSetting();
  const articles = showBlogOnWaitlist ? await listPublishedArticles(3) : [];
  const joinMode = await getEffectiveJoinMode();

  return (
    <main className="flex flex-col items-center bg-onwei-beige">
      <WaitlistHeader perks />

      <section className="w-full max-w-[90rem]">
        {/* Owner, 2026-11-30: the signup form sits beside the "Join the
            movement" box, and the animated cards move down beside the photo. */}
        <WaitlistCardScroll
          side={
            <InsidersJoinForm
              id="join-onwei-insiders"
              instagramUrl={instagramUrl}
              inviteOnly={joinMode === "INVITE_OR_APPLY"}
              className="flex w-full scroll-mt-36 flex-col gap-4 rounded-[1.875rem] px-0 pb-6 pt-2 desk:w-[41.5625rem] desk:scroll-mt-20 desk:gap-6 desk:px-14 desk:py-12"
            />
          }
        >
          {/* py-6/gap-4 on mobile (was py-12/gap-[1.875rem], same as desktop),
              this card sits next to the h-[18.75rem] card viewport on mobile;
              the old desktop-sized padding/gaps alone made that too tall. */}
          <div className="flex w-full flex-col gap-4 rounded-[1.875rem] bg-onwei-purple px-5 py-5 desk:w-[41.5625rem] desk:gap-[1.875rem] desk:px-14 desk:py-12">
            <div className="relative flex flex-col gap-3 desk:gap-6">
              {/* Figma mobile (node 945:4427) puts this line in normal flow
                  ABOVE the heading, right-aligned, ending right where "Join
                  the Movement" begins, not absolutely offset above the
                  card like desktop's -top-10/right-0 treatment (node
                  945:4241 area). At mobile's tighter py-6 card padding, that
                  desktop offset pushed the text 16px above the card's own
                  top edge, where it was getting cut off/hidden. desk: switches
                  back to the desktop absolute positioning, unaffected by
                  this element now coming first in the DOM since it's taken
                  out of flow at that breakpoint regardless of order. */}
              <p className="text-right font-script text-script-md uppercase leading-[1.2] text-onwei-green desk:absolute desk:-top-10 desk:right-0">
                this is just the warm up
              </p>
              <p className="font-display text-[2rem] font-bold uppercase leading-[1.1] text-onwei-white desk:text-[4rem]">
                Join the{" "}
                <span className="relative inline-block">
                  <Image
                    src="/images/waitlist/hero/movement-circle.svg"
                    alt=""
                    width={300}
                    height={64}
                    aria-hidden
                    className="pointer-events-none absolute -left-[0.875rem] top-[0.0625rem] h-auto w-[calc(100%+1.75rem)] max-w-none desk:-left-[1.125rem] desk:top-[0.125rem] desk:w-[calc(100%+2.25rem)]"
                  />
                  <span className="relative">movement</span>
                </span>
              </p>
              {/* Phones show the perks strip under the header instead
                  (owner, 2026-12-07). */}
              <p className="font-grotesk text-[length:max(0.875rem,11px)] leading-[1.3] text-onwei-white max-desk:hidden desk:text-[length:max(1.125rem,11px)]">
                Unlock an{" "}
                <span className="font-medium">
                  All Access Onwei Insiders Pass
                </span>{" "}
                for first picks, event access, exclusive offers, and fun
                surprises straight from the founders.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <WaitlistCountdown
                launchAt={launchAt.toISOString()}
                showCountdown={showCountdown}
                label={
                  joinMode === "INVITE_OR_APPLY"
                    ? "Join the Insiders while it's open"
                    : "Free to join, open to all for a limited time"
                }
              />
              {/* Owner, 2026-12-02: the dates replace the "I want in!"
                  button (the form now sits right below this card), in the
                  same navy strip, not clickable. Both dates are set in admin
                  Settings; the second line hides when it isn't set. */}
              <div className="flex w-full flex-col items-center gap-1.5 rounded-[1.875rem] bg-onwei-blue px-4 py-3 text-center desk:gap-2 desk:px-6 desk:py-4">
                <p className="text-balance font-display text-[1.25rem] font-bold uppercase leading-[1.1] text-onwei-green desk:text-[1.5rem]">
                  Pre-orders go live on <DayMonth date={launchAt} />, for
                  Insiders only.
                </p>
                {publicLaunchAt ? (
                  <p className="font-grotesk text-[length:max(0.75rem,11px)] leading-[1.3] text-onwei-white/75 desk:text-[length:max(1rem,11px)]">
                    Everyone else gets in on <DayMonth date={publicLaunchAt} />.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </WaitlistCardScroll>
      </section>

      <InsidersJoinSection
        instagramUrl={instagramUrl}
        side={
          <WaitlistCards className="relative order-1 aspect-square w-full desk:order-2 desk:aspect-auto desk:h-[39.6875rem] desk:w-[41.5625rem]" />
        }
      />

      <WaitlistBlogSection articles={articles} />

      <WaitlistFooter
        instagramUrl={instagramUrl}
        youtubeUrl={youtubeUrl}
        spotifyUrl={spotifyUrl}
      />
    </main>
  );
}
