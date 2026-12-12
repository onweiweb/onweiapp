import { AdminTabLinks, PageHeader } from "../_components/ui";
import { getSiteSetting, getStoreSettings } from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import { StoreSettingsForm } from "../_components/StoreSettingsForm";
import { requirePageSession } from "../_lib/requirePageSession";
import { SiteSettingForm } from "../_components/SiteSettingForm";
import { SignInCodesForm } from "../_components/SignInCodesForm";

const TABS = [
  { id: "site", label: "Site" },
  { id: "shop", label: "Delivery, payment and returns" },
  { id: "sign-in", label: "Sign-in codes" },
] as const;

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const staff = await requirePageSession("settings:view");
  const { tab: tabParam } = await searchParams;
  const tab =
    tabParam === "shop" ? "shop" : tabParam === "sign-in" ? "sign-in" : "site";

  if (tab === "sign-in") {
    const setting = await getSiteSetting();
    return (
      <main className="flex flex-col gap-6">
        <PageHeader
          title="Site settings"
          description="Choose how shoppers can get their sign-in code."
        />
        <AdminTabLinks basePath="/settings" tabs={TABS} active={tab} />
        <SignInCodesForm
          canManage={hasPermission(staff.permissions, "settings:manage")}
          initial={{
            email: setting.signInEmail,
            sms: setting.signInSms,
            whatsapp: setting.signInWhatsapp,
          }}
        />
      </main>
    );
  }

  if (tab === "shop") {
    const store = await getStoreSettings();
    const rupees = (paise: number) => paise / 100;
    return (
      <main className="flex flex-col gap-6">
        <PageHeader
          title="Site settings"
          description="Delivery fee and return rules for the shop. Cash on delivery is on the COD money page."
        />
        <AdminTabLinks basePath="/settings" tabs={TABS} active={tab} />
        <StoreSettingsForm
          canManage={hasPermission(staff.permissions, "settings:manage")}
          initial={{
            ...store,
            freeShippingThreshold: rupees(store.freeShippingThreshold),
            deliveryFee: rupees(store.deliveryFee),
          }}
        />
      </main>
    );
  }

  const setting = await getSiteSetting();

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Site settings"
        description="Switch the storefront between waitlist and live, and set the launch date."
      />
      <AdminTabLinks basePath="/settings" tabs={TABS} active={tab} />
      <SiteSettingForm
        initialSiteMode={setting.siteMode}
        initialLaunchAt={setting.launchAt.toISOString()}
        initialPublicLaunchAt={setting.publicLaunchAt?.toISOString() ?? ""}
        initialShowCountdown={setting.showCountdown}
        initialAllowInternationalPhone={setting.allowInternationalPhone}
        initialShowBlogOnWaitlist={setting.showBlogOnWaitlist}
        initialInstagramUrl={setting.instagramUrl ?? ""}
        initialLinkedinUrl={setting.linkedinUrl ?? ""}
        initialFacebookUrl={setting.facebookUrl ?? ""}
        initialYoutubeUrl={setting.youtubeUrl ?? ""}
        initialSpotifyUrl={setting.spotifyUrl ?? ""}
        initialContactAddress={setting.contactAddress ?? ""}
        initialContactPhone={setting.contactPhone ?? ""}
        initialContactEmail={setting.contactEmail ?? ""}
        initialLegal={{
          companyName: setting.companyName ?? "",
          companyCin: setting.companyCin ?? "",
          registeredAddress: setting.registeredAddress ?? "",
          grievanceOfficerName: setting.grievanceOfficerName ?? "",
          grievanceOfficerTitle: setting.grievanceOfficerTitle ?? "",
          grievanceOfficerEmail: setting.grievanceOfficerEmail ?? "",
          grievanceOfficerPhone: setting.grievanceOfficerPhone ?? "",
        }}
      />
    </main>
  );
}
