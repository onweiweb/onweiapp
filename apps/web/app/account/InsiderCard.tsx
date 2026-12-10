import Image from "@/_components/ScaledImage";

// The Onwei Insider card, drawn like the printed card in the Insider email
// artwork (public/images/email/insider-card.png): purple card, logo, "Let's
// get moving.", Insider pill, the pickleball player and the On Wei stamp.
// Shows the member's own code instead of a discount line (owner, 2026-12-10:
// the Insider % changes, Insider week is a different number).
export function InsiderCard({
  code,
  note,
}: {
  code: string;
  /** Small line under the card (card posting status), optional. */
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[1.586] w-full max-w-[30rem] overflow-hidden rounded-[1.25rem] bg-onwei-purple text-onwei-blue shadow-[0_0.75rem_1.75rem_rgba(22,24,69,0.18)]">
        <div className="absolute left-[7%] top-[11%] flex items-center gap-2">
          <Image
            src="/images/email/onwei-logo.png"
            alt="Onwei"
            width={96}
            height={17.4}
          />
          <p className="font-display text-[length:max(0.4375rem,7px)] font-bold uppercase leading-[1.1]">
            Own your
            <br />
            effort.
          </p>
        </div>

        <p className="absolute right-[6%] top-[9%] rounded-full bg-onwei-blue px-3 py-1 font-grotesk text-[length:max(0.625rem,9px)] font-bold uppercase tracking-[0.2em] text-onwei-beige">
          Insider
        </p>

        <div className="absolute left-[7%] top-[30%]">
          <p className="font-display text-[length:max(1.75rem,20px)] font-bold uppercase leading-[0.95]">
            Let&apos;s get
            <br />
            moving.
          </p>
          <p className="mt-1 font-script text-[length:max(1.125rem,14px)] leading-none">
            You&rsquo;re warmed up.
          </p>
        </div>

        <p className="absolute bottom-[9%] left-[7%] rounded-[0.75rem] border-2 border-dashed border-onwei-blue bg-onwei-beige px-4 py-1.5 font-grotesk text-[length:max(1.125rem,15px)] font-bold tracking-[0.25em] text-onwei-blue">
          {code}
        </p>

        <Image
          src="/images/hero/badge-stamp.svg"
          alt=""
          width={58}
          height={54}
          aria-hidden
          className="absolute bottom-[6%] right-[30%]"
        />
        <Image
          src="/images/account/insider-player.svg"
          alt=""
          width={92}
          height={150}
          aria-hidden
          className="absolute bottom-[4%] right-[7%] h-auto w-[30%]"
        />
      </div>
      {note ? (
        <p className="font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue">
          {note}
        </p>
      ) : null}
    </div>
  );
}
