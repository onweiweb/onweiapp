import Image from "@/_components/ScaledImage";
import { cachedListHiddenCategorySlugs } from "../../lib/cachedCatalog";
import { showsCategoryLink } from "../../lib/hiddenCategories";
import Link from "next/link";
import { getSiteSetting, visibleIds, type SiteTextKey } from "@onwei/core";
import { getSiteContentForRequest } from "../../lib/siteContent";
import { TextLines } from "./TextLines";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  SpotifyIcon,
  YouTubeIcon,
} from "./SocialIcons";
import { NewsletterForm } from "./NewsletterForm";

// Each column's links: where they go is fixed here, names, order and
// hidden links come from admin (Site text > Footer). Ids match core's
// SITE_LAYOUTS lists.
type FooterLink = {
  text: SiteTextKey;
  href: string;
  /** Mobile frame (761:5259) wording, for example "Shipping & Returns". */
  phoneText?: SiteTextKey;
  mobileWidth?: string;
  desktopOnly?: true;
};

const FOOTER_COLUMNS: readonly {
  heading: SiteTextKey;
  layout: "footer.shop" | "footer.about" | "footer.policies";
  links: Record<string, FooterLink>;
}[] = [
  {
    heading: "footer.col.shop",
    layout: "footer.shop",
    links: {
      pickleball: {
        text: "footer.link.pickleball",
        href: "/collection/pickleball",
      },
      pilates: { text: "footer.link.pilates", href: "/collection/pilates" },
      bestsellers: { text: "footer.link.bestsellers", href: "/collection/all" },
      findYourWei: {
        text: "footer.link.findYourWei",
        href: "/insiders",
        desktopOnly: true,
      },
    },
  },
  {
    heading: "footer.col.about",
    layout: "footer.about",
    links: {
      ourStory: { text: "footer.link.ourStory", href: "/about" },
      blogs: { text: "footer.link.blogs", href: "/journal" },
      // Owner, 2026-12-23: the FAQs page (/faqs).
      faqs: { text: "footer.link.faqs", href: "/faqs" },
      contact: { text: "footer.link.contact", href: "/contact" },
    },
  },
  {
    heading: "footer.col.policies",
    layout: "footer.policies",
    links: {
      returns: {
        text: "footer.link.returns",
        href: "/refunds",
        phoneText: "footer.link.returnsPhone",
        mobileWidth: "max-desk:w-[5.625rem]",
      },
      privacy: {
        text: "footer.link.privacy",
        href: "/privacy",
        mobileWidth: "max-desk:w-[4.375rem]",
      },
      terms: {
        text: "footer.link.terms",
        href: "/terms",
        phoneText: "footer.link.termsPhone",
      },
      warranty: { text: "footer.link.warranty", href: "/warranty" },
    },
  },
];

// Figma's desktop newsletter headline differs per page: Homepage says "Move
// with Onwei", Collection says "Stay in the loop" (the mobile frame always
// says "Stay in the loop").
export async function SiteFooter({
  homeHeading = false,
}: {
  /** Computers show the homepage's newsletter heading (Homepage, checkout). */
  homeHeading?: boolean;
}) {
  const [
    { instagramUrl, linkedinUrl, facebookUrl, youtubeUrl, spotifyUrl },
    hiddenSlugs,
    { text, layouts },
  ] = await Promise.all([
    getSiteSetting(),
    cachedListHiddenCategorySlugs(),
    getSiteContentForRequest(),
  ]);

  return (
    <footer>
      <div className="flex flex-col items-center bg-onwei-purple px-3 py-14 desk:px-14 desk:py-12">
        <div className="relative flex w-full max-w-[90rem] flex-col items-stretch gap-[5.4375rem] desk:flex-row desk:items-end">
          <Image
            src="/images/footer/illustration-runner.svg"
            alt=""
            width={210}
            height={342}
            aria-hidden
            className="pointer-events-none absolute right-2 top-[-5.0625rem] z-10 hidden desk:block"
          />
          <div className="flex flex-1 flex-col gap-16 desk:flex-row desk:gap-[8.5rem]">
            {/* Figma's mobile footer (node 761:5205) has no brand column
                (wordmark, definition copy, runner), only the newsletter, the
                stamp and the link grid, so it is desktop-only here. */}
            <div className="relative hidden w-full max-w-[25.0625rem] flex-col gap-8 desk:flex desk:self-center">
              <div className="flex w-full max-w-[23.1875rem] flex-col items-start gap-5">
                <Image
                  src="/images/footer/logo-circle.svg"
                  alt=""
                  width={113}
                  height={113}
                  aria-hidden
                />
                <p className="font-display text-[4rem] font-bold uppercase leading-[0.9] text-onwei-beige">
                  {text["footer.brand.word"]}
                </p>
                <p className="font-display text-[length:max(1rem,11px)] font-semibold uppercase leading-[1.375] text-onwei-beige">
                  {text["footer.brand.say"]}
                </p>
              </div>
              {/* Figma 758:2565 is one block of text: a navy line over the
                  green marker, ONWEI (n.), then three numbered meanings
                  separated by blank lines, the last one in bold. The marker
                  art (758:2538) is absolute to this column, 36px left of it
                  and 243px down. Em dashes from the Figma copy are written
                  as hyphens (house rule). */}
              <Image
                src="/images/footer/brand-asset-1.png"
                alt=""
                width={444}
                height={66}
                aria-hidden
                className="pointer-events-none absolute -left-9 top-[15.1994rem] max-w-none"
              />
              <p className="relative z-10 whitespace-pre-wrap leading-[0] text-onwei-beige">
                <span className="font-display text-[length:max(1rem,11px)] font-semibold uppercase leading-[1.375] text-onwei-blue">
                  {text["footer.brand.rhyme"]}
                </span>
                <span className="font-display text-[length:max(1rem,11px)] font-semibold leading-[1.375]">
                  {`\n\n\n${text["footer.brand.noun"]}`}
                </span>
                <span className="font-grotesk text-body leading-[1.3]">
                  {`\n1. ${text["footer.brand.meaning1"]}\n\n2. ${text["footer.brand.meaning2"]}\n\n3. `}
                </span>
                <span className="font-grotesk text-body font-bold leading-[1.3]">
                  {text["footer.brand.meaning3"]}
                </span>
              </p>
            </div>

            <div className="relative flex flex-1 flex-col items-center gap-14 desk:items-stretch desk:gap-[5.4375rem]">
              {/* Figma 758:2603: a 74x112 crop of the brand sprite (pre-cropped file, the full 4096px sprite was slow to decode), tilted 12deg,
                  absolute to this column. */}
              <div className="pointer-events-none absolute left-[29.678rem] top-[4.816rem] hidden h-[7.78rem] w-[5.9727rem] items-center justify-center desk:flex">
                <div className="relative h-[6.9711rem] w-[4.6242rem] rotate-12 overflow-hidden">
                  <Image
                    src="/images/footer/brand-asset-2-crop.png"
                    alt=""
                    fill
                    sizes="75px"
                    aria-hidden
                    className="object-cover"
                  />
                </div>
              </div>
              <div className="flex w-full flex-col items-center gap-6 desk:items-start">
                <div className="flex w-full max-w-[23.75rem] flex-col gap-4 text-center text-onwei-beige desk:text-left">
                  <p className="font-display text-[2.5rem] font-bold uppercase leading-[0.9] desk:text-[4.375rem]">
                    {/* Figma: desktop 758:2570 "Move with Onwei", mobile
                        761:5209 "Stay in the loop". */}
                    <span className="desk:hidden">
                      <TextLines text={text["footer.newsletter.title"]} />
                    </span>
                    <span className="hidden desk:inline">
                      <TextLines
                        text={
                          text[
                            homeHeading
                              ? "footer.newsletter.titleHome"
                              : "footer.newsletter.title"
                          ]
                        }
                      />
                    </span>
                  </p>
                  <p className="font-grotesk text-body">
                    {text["footer.newsletter.body1"]}{" "}
                    <br className="desk:hidden" />
                    {text["footer.newsletter.body2"]}{" "}
                    <br className="desk:hidden" />
                    {text["footer.newsletter.body3"]}
                  </p>
                </div>
                <NewsletterForm />
              </div>

              {/* Mobile: stamp, then a 2x2 link grid (Shop/About, Policies/
                  Connect). `desk:contents` hands the children back to the
                  desktop flex column. */}
              <div className="flex flex-col items-center gap-6 desk:contents">
                <Image
                  src="/images/footer/stamp-mobile.svg"
                  alt=""
                  width={154}
                  height={154}
                  aria-hidden
                  className="h-[9.6rem] w-[9.6rem] desk:hidden"
                />
                <div className="grid grid-cols-[11.5rem_7.125rem] gap-x-6 gap-y-12 desk:flex desk:flex-wrap desk:gap-8">
                  {FOOTER_COLUMNS.map((column) => (
                    <div
                      key={column.layout}
                      className="flex w-auto flex-col gap-[1.125rem] text-onwei-beige desk:w-[11.25rem] desk:gap-6"
                    >
                      <p className="font-display text-[length:max(1rem,11px)] font-semibold uppercase tracking-[-0.01rem]">
                        {text[column.heading]}
                      </p>
                      <ul className="flex flex-col gap-4 font-grotesk font-medium leading-[1.3] text-[length:max(1rem,11px)]">
                        {visibleIds(layouts[column.layout])
                          .flatMap((id) => {
                            const link = column.links[id];
                            return link &&
                              showsCategoryLink(link.href, hiddenSlugs)
                              ? [link]
                              : [];
                          })
                          .map((link) => (
                            <li
                              key={link.href}
                              className={
                                link.desktopOnly ? "max-desk:hidden" : undefined
                              }
                            >
                              <Link
                                href={link.href}
                                className={
                                  link.mobileWidth
                                    ? `block ${link.mobileWidth}`
                                    : undefined
                                }
                              >
                                {link.phoneText ? (
                                  <>
                                    <span className="whitespace-pre-line desk:hidden">
                                      {text[link.phoneText]}
                                    </span>
                                    <span className="max-desk:hidden">
                                      {text[link.text]}
                                    </span>
                                  </>
                                ) : (
                                  text[link.text]
                                )}
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                  <div className="flex flex-1 flex-col gap-[1.125rem] text-onwei-beige desk:gap-6">
                    <p className="font-display text-[length:max(1rem,11px)] font-semibold uppercase tracking-[-0.01rem]">
                      {text["footer.col.connect"]}
                    </p>
                    <div className="flex items-center gap-4">
                      {instagramUrl ? (
                        <a
                          href={instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Onwei on Instagram"
                          className="ui-icon block"
                        >
                          <InstagramIcon />
                        </a>
                      ) : null}
                      {linkedinUrl ? (
                        <a
                          href={linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Onwei on LinkedIn"
                          className="ui-icon block"
                        >
                          <LinkedInIcon />
                        </a>
                      ) : null}
                      {facebookUrl ? (
                        <a
                          href={facebookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Onwei on Facebook"
                          className="ui-icon block"
                        >
                          <FacebookIcon />
                        </a>
                      ) : null}
                      {youtubeUrl ? (
                        <a
                          href={youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Onwei on YouTube"
                          className="ui-icon block"
                        >
                          <YouTubeIcon />
                        </a>
                      ) : null}
                      {spotifyUrl ? (
                        <a
                          href={spotifyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Onwei on Spotify"
                          className="ui-icon block"
                        >
                          <SpotifyIcon />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-start justify-center bg-onwei-blue px-3 py-2 desk:px-14">
        <p className="font-grotesk text-label uppercase text-onwei-white">
          {text["footer.copyright"]}
        </p>
      </div>
    </footer>
  );
}
