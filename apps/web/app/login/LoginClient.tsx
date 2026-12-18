"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { NameStep } from "@/_components/commerce/NameStep";
import { SignInPanel } from "@/_components/commerce/SignInPanel";

export function LoginClient({ next }: { next: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [askName, setAskName] = useState(false);
  // Signed in on My Account or an order page itself: rebuild that page.
  // From /login: go to the page they wanted. Never both at once (a push
  // plus a refresh raced and could leave an empty screen).
  const go = () => {
    if (next === pathname) router.refresh();
    else router.replace(next);
  };
  if (askName) return <NameStep onDone={go} />;
  return (
    <SignInPanel
      heading="Sign in"
      intro="We'll send a one-time code. Waitlist members, use the same email or phone."
      onDone={async ({ needsName }) => {
        if (needsName) {
          setAskName(true);
          return;
        }
        go();
        // The next page replaces this one: keep "Signing you in..." up until
        // it does (at most 15s, then the box frees itself).
        await new Promise((resolve) => setTimeout(resolve, 15_000));
      }}
    />
  );
}
