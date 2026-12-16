"use client";

import { useEffect, useState } from "react";

/** Which sign-in codes are switched on in admin (Settings > Sign-in codes). */
export interface SignInOptions {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
}

// Everything on until the server answers: the server re-routes or refuses a
// switched-off channel anyway, so a stale guess never sends the wrong way.
const ALL_ON: SignInOptions = { email: true, sms: true, whatsapp: true };

let request: Promise<SignInOptions> | null = null;

/** The switches, fetched once per page load (shared). */
export function loadSignInOptions(): Promise<SignInOptions> {
  request ??= fetch("/api/auth/sign-in-options", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<SignInOptions>) : ALL_ON))
    .catch(() => {
      request = null;
      return ALL_ON;
    });
  return request;
}

/** Fetched once per page load, shared by every sign-in box on the page. */
export function useSignInOptions(): SignInOptions {
  const [options, setOptions] = useState<SignInOptions>(ALL_ON);
  useEffect(() => {
    let live = true;
    void loadSignInOptions().then((o) => {
      if (live) setOptions(o);
    });
    return () => {
      live = false;
    };
  }, []);
  return options;
}

/** The phone channels to offer, WhatsApp first. */
export function phoneChannels(
  options: SignInOptions,
): Array<"WHATSAPP" | "SMS"> {
  const list: Array<"WHATSAPP" | "SMS"> = [];
  if (options.whatsapp) list.push("WHATSAPP");
  if (options.sms) list.push("SMS");
  return list;
}
