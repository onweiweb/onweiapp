import Image from "@/_components/ScaledImage";
import { ScrollReveal } from "@/_components/ScrollReveal";
import { SitePhoto } from "@/_components/SitePhoto";
import { cachedSitePhotos } from "../../lib/cachedCatalog";
import { WaitlistForm } from "@/_components/WaitlistForm";
import { InsiderAccessForm } from "@/_components/InsiderAccessForm";

interface JoinFormProps {
  instagramUrl: string | null;
  place?: "waitlist" | "insiders";
  /** Insiders join mode "invite or apply": the invite and apply form. */
  inviteOnly?: boolean;
}

/**
 * The "join onwei insiders" heading and signup form. Beside the photo on
 * /insiders; beside the "Join the movement" box on the waitlist page
 * (owner, 2026-11-30). `id` is the anchor for links to the form.
 */
export function InsidersJoinForm({
  instagramUrl,
  place = "waitlist",
  inviteOnly = false,
  id,
  className = "order-1 flex w-full flex-col gap-6 rounded-[1.875rem] px-0 py-6 desk:order-2 desk:w-[41.5625rem] desk:px-14 desk:py-12",
}: JoinFormProps & { id?: string; className?: string }) {
  return (
    <ScrollReveal as="div" delay={0.1} id={id} className={className}>
      <div className="flex flex-col gap-3 max-desk:px-2">
        <p className="font-display text-[2.25rem] font-bold uppercase leading-[0.9] text-onwei-blue desk:text-[3rem]">
          Become an Insider
        </p>
        {/* Owner, 2026-12-07: the waitlist page drops the "takes under a
            minute" line so the form fits on a phone's first screen. */}
        {inviteOnly || place === "insiders" ? (
          <p className="font-grotesk text-[length:max(0.875rem,11px)] leading-[1.3] text-onwei-blue">
            {inviteOnly
              ? "Insiders is invite-only. Get in with an Insider's number, or apply and we'll get back to you."
              : "Takes under a minute. Your personal Insider code comes by email."}
          </p>
        ) : null}
      </div>
      {inviteOnly ? (
        <InsiderAccessForm />
      ) : (
        <WaitlistForm instagramUrl={instagramUrl} place={place} />
      )}
    </ScrollReveal>
  );
}

// Figma node 945:4323 (web) / 945:4451 (mobile), "join onwei insiders": the
// photo plus the signup form. Used on the waitlist page before launch and on
// /insiders after it (owner-approved reuse, 2026-11-16), so both stay one design.
// `side` replaces the form (the waitlist page puts the animated cards here).
export async function InsidersJoinSection({
  side,
  ...form
}: JoinFormProps & { side?: React.ReactNode }) {
  // The photo is replaceable in admin (Site photos, "Plank photo").
  const photos = await cachedSitePhotos();
  return (
    <section
      id={side ? undefined : "join-onwei-insiders"}
      className="flex w-full max-w-[90rem] flex-col gap-8 px-3 py-6 desk:flex-row desk:items-center desk:justify-between desk:px-11 desk:py-14"
    >
      <ScrollReveal
        as="div"
        className="relative order-2 aspect-square w-full overflow-hidden rounded-[1.875rem] desk:order-1 desk:aspect-auto desk:h-[39.6875rem] desk:w-[41.5625rem]"
      >
        <div className="absolute left-[0.01%] top-[-8.37%] h-[150%] w-full desk:left-[-0.13%] desk:top-[-9.76%] desk:h-[157.09%]">
          <SitePhoto
            photo={photos["shared.plank"]}
            alt=""
            sizes="(min-width: 768px) 665px, 100vw"
          />
        </div>
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute right-[6.92%] top-[6.94%] aspect-square w-[11.73%] max-desk:hidden">
          <Image
            src="/images/waitlist/photo/photo-badge.svg"
            alt=""
            fill
            aria-hidden
          />
        </div>
      </ScrollReveal>

      {side ?? <InsidersJoinForm {...form} />}
    </section>
  );
}
