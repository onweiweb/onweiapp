"use client";

import { useEffect, useRef, useState } from "react";

export interface PincodePlace {
  city: string | null;
  state: string | null;
}

/**
 * Looks up the city and state for a 6-digit PIN (iThink, through
 * /api/checkout/pincode) and hands them to `onPlace`. Forms fill only empty
 * fields with it, so nothing the shopper typed is overwritten. A failed or
 * unknown lookup does nothing.
 */
export function usePincodePlace(
  pin: string,
  onPlace: (place: PincodePlace) => void,
): void {
  const handler = useRef(onPlace);
  useEffect(() => {
    handler.current = onPlace;
  });

  useEffect(() => {
    const value = pin.replace(/\s/g, "");
    if (!/^[1-9]\d{5}$/.test(value)) return;
    const controller = new AbortController();
    fetch(`/api/checkout/pincode?pin=${value}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            known?: boolean;
            city?: string | null;
            state?: string | null;
          } | null,
        ) => {
          if (!data?.known) return;
          if (!data.city && !data.state) return;
          handler.current({
            city: data.city ?? null,
            state: data.state ?? null,
          });
        },
      )
      .catch(() => {});
    return () => controller.abort();
  }, [pin]);
}

/** Fills only the empty city and state fields. */
export function fillEmpty<T extends { city: string; state: string }>(
  values: T,
  place: PincodePlace,
  states: readonly string[],
): T {
  const state =
    !values.state && place.state && states.includes(place.state)
      ? place.state
      : values.state;
  const city = !values.city.trim() && place.city ? place.city : values.city;
  return city === values.city && state === values.state
    ? values
    : { ...values, city, state };
}

/** What a 6-digit pincode tells us, for the line under the pincode box. */
export type PincodeInfo =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "unknown" }
  | {
      status: "known";
      city: string | null;
      state: string | null;
      deliverable: boolean;
      cod: boolean;
    };

/**
 * Looks up a full pincode (iThink, through /api/checkout/pincode): place,
 * whether we deliver there and whether Cash on Delivery works. "unknown"
 * when the lookup can't say; the form then asks for city and state.
 */
export function usePincodeInfo(
  pin: string,
  /** Called once per looked-up pincode the lookup knows. */
  onKnown?: (place: PincodePlace) => void,
): PincodeInfo {
  const handler = useRef(onKnown);
  useEffect(() => {
    handler.current = onKnown;
  });
  const value = pin.replace(/\s/g, "");
  const valid = /^[1-9]\d{5}$/.test(value);
  const [result, setResult] = useState<{
    pin: string;
    info: PincodeInfo;
  } | null>(null);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    fetch(`/api/checkout/pincode?pin=${value}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            known?: boolean;
            deliverable?: boolean;
            cod?: boolean;
            city?: string | null;
            state?: string | null;
          } | null,
        ) => {
          if (data?.known && (data.city || data.state))
            handler.current?.({
              city: data.city ?? null,
              state: data.state ?? null,
            });
          setResult({
            pin: value,
            info: data?.known
              ? {
                  status: "known",
                  city: data.city ?? null,
                  state: data.state ?? null,
                  deliverable: Boolean(data.deliverable),
                  cod: Boolean(data.cod),
                }
              : { status: "unknown" },
          });
        },
      )
      .catch((error: unknown) => {
        if ((error as Error)?.name === "AbortError") return;
        setResult({ pin: value, info: { status: "unknown" } });
      });
    return () => controller.abort();
  }, [value, valid]);

  if (!valid) return { status: "idle" };
  return result?.pin === value ? result.info : { status: "checking" };
}
