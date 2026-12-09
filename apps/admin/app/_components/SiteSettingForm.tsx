"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdminInput,
  AdminSelect,
  AdminTextarea,
  FormBar,
  useToast,
} from "./ui";

type SiteMode = "WAITLIST" | "PREORDERS" | "LIVE";

const MODE_OPTIONS: Array<{
  value: SiteMode;
  label: string;
  consequence: string;
}> = [
  {
    value: "WAITLIST",
    label: "Waitlist only",
    consequence:
      "Every visitor is sent to the coming-soon page, nothing else on the site is reachable.",
  },
  {
    value: "PREORDERS",
    label: "Pre-orders open",
    consequence:
      "Only the pre-order campaign's products are shown, and only Insiders can order them (paid in full). Menus hide categories with nothing on pre-order. Every shopping bag is emptied when you switch this on. Needs a pre-order campaign that is switched on and not over yet.",
  },
  {
    value: "LIVE",
    label: "Fully live",
    consequence: "The normal store, open to everyone, with regular checkout.",
  },
];

function toDatetimeLocalValue(iso: string): string {
  // <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in the viewer's
  // own timezone, not the UTC ISO string the API returns.
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

const LEGAL_FIELDS = [
  {
    key: "companyName",
    label: "Company name",
    placeholder: "KYROFIT PRIVATE LIMITED",
    type: "",
  },
  {
    key: "companyCin",
    label: "CIN (Corporate Identity Number)",
    placeholder: "U00000KA2025PTC000000",
    type: "",
  },
  {
    key: "registeredAddress",
    label: "Registered office address",
    placeholder: "Street, City, State, PIN code",
    type: "area",
  },
  {
    key: "grievanceOfficerName",
    label: "Grievance Officer name",
    placeholder: "",
    type: "",
  },
  {
    key: "grievanceOfficerTitle",
    label: "Grievance Officer designation",
    placeholder: "e.g. Director",
    type: "",
  },
  {
    key: "grievanceOfficerEmail",
    label: "Grievance Officer email",
    placeholder: "grievance@onwei.in",
    type: "email",
  },
  {
    key: "grievanceOfficerPhone",
    label: "Grievance Officer phone",
    placeholder: "+91 98765 43210",
    type: "",
  },
] as const;
type LegalKey = (typeof LEGAL_FIELDS)[number]["key"];

export function SiteSettingForm({
  initialSiteMode,
  initialLaunchAt,
  initialPublicLaunchAt,
  initialShowCountdown,
  initialAllowInternationalPhone,
  initialShowBlogOnWaitlist,
  initialInstagramUrl,
  initialLinkedinUrl,
  initialFacebookUrl,
  initialYoutubeUrl,
  initialSpotifyUrl,
  initialContactAddress,
  initialContactPhone,
  initialContactEmail,
  initialLegal,
}: {
  initialSiteMode: SiteMode;
  initialLaunchAt: string;
  /** ISO date, or empty when not set. */
  initialPublicLaunchAt: string;
  initialShowCountdown: boolean;
  initialAllowInternationalPhone: boolean;
  initialShowBlogOnWaitlist: boolean;
  initialInstagramUrl: string;
  initialLinkedinUrl: string;
  initialFacebookUrl: string;
  initialYoutubeUrl: string;
  initialSpotifyUrl: string;
  initialContactAddress: string;
  initialContactPhone: string;
  initialContactEmail: string;
  /** Company and Grievance Officer details, shown only when filled in. */
  initialLegal: Record<LegalKey, string>;
}) {
  const router = useRouter();
  const [siteMode, setSiteMode] = useState<SiteMode>(initialSiteMode);
  const [launchAt, setLaunchAt] = useState(
    toDatetimeLocalValue(initialLaunchAt),
  );
  const [publicLaunchAt, setPublicLaunchAt] = useState(
    initialPublicLaunchAt ? toDatetimeLocalValue(initialPublicLaunchAt) : "",
  );
  const [showCountdown, setShowCountdown] = useState(initialShowCountdown);
  const [allowInternationalPhone, setAllowInternationalPhone] = useState(
    initialAllowInternationalPhone,
  );
  const [showBlogOnWaitlist, setShowBlogOnWaitlist] = useState(
    initialShowBlogOnWaitlist,
  );
  const [instagramUrl, setInstagramUrl] = useState(initialInstagramUrl);
  const [linkedinUrl, setLinkedinUrl] = useState(initialLinkedinUrl);
  const [facebookUrl, setFacebookUrl] = useState(initialFacebookUrl);
  const [youtubeUrl, setYoutubeUrl] = useState(initialYoutubeUrl);
  const [spotifyUrl, setSpotifyUrl] = useState(initialSpotifyUrl);
  const [contactAddress, setContactAddress] = useState(initialContactAddress);
  const [contactPhone, setContactPhone] = useState(initialContactPhone);
  const [contactEmail, setContactEmail] = useState(initialContactEmail);
  const [legal, setLegal] = useState(initialLegal);
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);

  // Save stays off until something differs from what was last saved.
  const current = JSON.stringify([
    siteMode,
    launchAt,
    publicLaunchAt,
    showCountdown,
    allowInternationalPhone,
    showBlogOnWaitlist,
    instagramUrl.trim(),
    linkedinUrl.trim(),
    facebookUrl.trim(),
    youtubeUrl.trim(),
    spotifyUrl.trim(),
    contactAddress.trim(),
    contactPhone.trim(),
    contactEmail.trim(),
    legal,
  ]);
  const [baseline, setBaseline] = useState(current);
  const dirty = current !== baseline;

  const selectedMode = MODE_OPTIONS.find((option) => option.value === siteMode);
  const modeChanged = siteMode !== initialSiteMode;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteMode,
          launchAt: new Date(launchAt).toISOString(),
          publicLaunchAt: publicLaunchAt
            ? new Date(publicLaunchAt).toISOString()
            : null,
          showCountdown,
          allowInternationalPhone,
          showBlogOnWaitlist,
          instagramUrl: instagramUrl.trim() || null,
          linkedinUrl: linkedinUrl.trim() || null,
          facebookUrl: facebookUrl.trim() || null,
          youtubeUrl: youtubeUrl.trim() || null,
          spotifyUrl: spotifyUrl.trim() || null,
          contactAddress: contactAddress.trim() || null,
          contactPhone: contactPhone.trim() || null,
          contactEmail: contactEmail.trim() || null,
          ...Object.fromEntries(
            LEGAL_FIELDS.map((f) => [f.key, legal[f.key].trim() || null]),
          ),
        }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string };

      if (!data.ok) {
        toast(data.error ?? "Something went wrong. Please try again.", "error");
        setSubmitting(false);
        return;
      }

      setBaseline(current);
      toast("Saved.", "success");
      setSubmitting(false);
      router.refresh();
    } catch {
      toast("Something went wrong. Please try again.", "error");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid max-w-5xl gap-x-12 gap-y-8 lg:grid-cols-2"
    >
      <FormBar
        className="lg:col-span-2"
        standalone
        title="Site"
        description="Site mode, launch date, social links and contact details."
        dirty={dirty}
        saving={submitting}
        saveLabel="Save changes"
      />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="siteMode" className="text-sm font-medium">
            What the public site shows right now
          </label>
          <AdminSelect
            id="siteMode"
            value={siteMode}
            onChange={(event) => setSiteMode(event.target.value as SiteMode)}
          >
            {MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </AdminSelect>
          {selectedMode ? (
            <p
              className={`text-xs ${modeChanged ? "font-medium text-onwei-black" : "text-onwei-blue/70"}`}
            >
              {modeChanged
                ? "This takes effect within about 15 seconds of saving: "
                : ""}
              {selectedMode.consequence}
            </p>
          ) : null}
        </div>

        {siteMode === "WAITLIST" ? (
          <div className="flex flex-col gap-6 rounded-[20px] border border-onwei-blue/10 p-4">
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold">Waitlist page</p>
              <p className="text-xs text-onwei-blue/70">
                Only shown while the site is in waitlist mode.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={showCountdown}
                  onChange={(event) => setShowCountdown(event.target.checked)}
                />
                Show the countdown clock on the waitlist page
              </label>
              <p className="text-xs text-onwei-blue/70">
                Turn this off to show a &quot;Coming soon&quot; message with a
                moving loader instead of the clock.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="launchAt" className="text-sm font-medium">
                Insider pre-orders open
              </label>
              <AdminInput
                id="launchAt"
                type="datetime-local"
                value={launchAt}
                onChange={(event) => setLaunchAt(event.target.value)}
                className="w-full max-w-xs"
              />
              <p className="text-xs text-onwei-blue/70">
                The waitlist page counts down to this date and time (your own
                timezone) and shows it as &quot;Pre-orders go live on 10th Dec,
                for Insiders only.&quot;
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="publicLaunchAt" className="text-sm font-medium">
                Everyone else gets in
              </label>
              <AdminInput
                id="publicLaunchAt"
                type="datetime-local"
                value={publicLaunchAt}
                onChange={(event) => setPublicLaunchAt(event.target.value)}
                className="w-full max-w-xs"
              />
              <p className="text-xs text-onwei-blue/70">
                Shown under it on the waitlist page as &quot;Everyone else gets
                in on 16th Dec.&quot; Leave empty to hide that line.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={showBlogOnWaitlist}
                  onChange={(event) =>
                    setShowBlogOnWaitlist(event.target.checked)
                  }
                />
                Show blog posts on the waitlist page
              </label>
              <p className="text-xs text-onwei-blue/70">
                Adds a &quot;From the playbook&quot; row with your 3 latest
                published posts above the footer, and lets visitors open the
                Blogs page while the site is still in waitlist mode. Nothing
                shows until at least one post is published.
              </p>
            </div>
          </div>
        ) : null}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={allowInternationalPhone}
            onChange={(event) =>
              setAllowInternationalPhone(event.target.checked)
            }
          />
          Accept phone numbers from outside India (sign-in and Insider signups)
        </label>
      </div>

      <div className="flex flex-col gap-3 border-t border-onwei-blue/10 pt-6 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">Social links</p>
          <p className="text-xs text-onwei-blue/70">
            Shown as icons in the site footer. Leave a field blank to hide that
            icon instead of linking somewhere empty.
          </p>
        </div>

        <label className="flex flex-col gap-1.5 text-sm">
          Instagram
          <AdminInput
            value={instagramUrl}
            onChange={(event) => setInstagramUrl(event.target.value)}
            placeholder="https://www.instagram.com/onweimoves"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          LinkedIn
          <AdminInput
            value={linkedinUrl}
            onChange={(event) => setLinkedinUrl(event.target.value)}
            placeholder="https://www.linkedin.com/company/onwei"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Facebook
          <AdminInput
            value={facebookUrl}
            onChange={(event) => setFacebookUrl(event.target.value)}
            placeholder="https://www.facebook.com/onwei"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          YouTube
          <AdminInput
            value={youtubeUrl}
            onChange={(event) => setYoutubeUrl(event.target.value)}
            placeholder="https://www.youtube.com/@onwei"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Spotify
          <AdminInput
            value={spotifyUrl}
            onChange={(event) => setSpotifyUrl(event.target.value)}
            placeholder="https://open.spotify.com/user/onwei"
          />
        </label>

        <div className="flex flex-col gap-1 pt-4">
          <p className="text-sm font-medium">Contact details</p>
          <p className="text-xs text-onwei-blue/70">
            Shown under &quot;For more support&quot; on the Contact Us page.
            Messages from its form are emailed to the support email and saved
            under Messages. Leave a field blank to hide it.
          </p>
        </div>

        <label className="flex flex-col gap-1.5 text-sm">
          Address
          <AdminTextarea
            rows={4}
            value={contactAddress}
            onChange={(event) => setContactAddress(event.target.value)}
            placeholder={"Street\nCity\nState and PIN code"}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Phone
          <AdminInput
            value={contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
            placeholder="+91 98765 43210"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Support email
          <AdminInput
            type="email"
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
            placeholder="support@onwei.in"
          />
        </label>

        <div className="flex flex-col gap-1 pt-4">
          <p className="text-sm font-medium">Company and grievance details</p>
          <p className="text-xs text-onwei-blue/70">
            Required by Indian law for an online shop. Shown in small text at
            the bottom of every page, and the Grievance Officer on the Contact
            Us and Terms pages. Leave a field blank to hide it.
          </p>
        </div>
        {LEGAL_FIELDS.map((field) => (
          <label key={field.key} className="flex flex-col gap-1.5 text-sm">
            {field.label}
            {field.type === "area" ? (
              <AdminTextarea
                rows={3}
                value={legal[field.key]}
                onChange={(event) =>
                  setLegal((l) => ({ ...l, [field.key]: event.target.value }))
                }
                placeholder={field.placeholder}
              />
            ) : (
              <AdminInput
                type={field.type === "email" ? "email" : "text"}
                value={legal[field.key]}
                onChange={(event) =>
                  setLegal((l) => ({ ...l, [field.key]: event.target.value }))
                }
                placeholder={field.placeholder}
              />
            )}
          </label>
        ))}
      </div>
    </form>
  );
}
