import {
  META_EVENT_ID,
  getClientIp,
  metaAdsFromRequest,
  metaUserForCustomer,
  sendMetaEvent,
  type MetaEventName,
  type MetaUserInput,
} from "@onwei/core";
import { after } from "next/server";
import { z } from "zod";

/** The optional event id a form sends with its request (same as the pixel's). */
export const metaEventIdField = z
  .string()
  .regex(META_EVENT_ID)
  .optional()
  .catch(undefined);

/**
 * Sends our server's copy of a shop event after the response, with the
 * browser's details from this request and what we know about the shopper.
 * Does nothing without an event id (the browser didn't send the pixel event,
 * e.g. ad cookies declined) or when the shopper declined ad cookies. Never
 * throws and never slows the response.
 */
export function sendMetaFromRequest(
  request: Request,
  input: {
    eventName: MetaEventName;
    eventId: string | undefined;
    customerId?: string | null;
    /** Details the request itself carried (e.g. the contact form's email). */
    user?: MetaUserInput;
    customData?: Record<string, unknown> | null;
  },
): void {
  if (!input.eventId) return;
  // Read the headers now: the request is gone once the response is sent.
  const context = metaAdsFromRequest(request, getClientIp(request));
  if (!context) return;
  const eventId = input.eventId;
  const task = async () => {
    const known = await metaUserForCustomer(input.customerId);
    await sendMetaEvent({
      eventName: input.eventName,
      eventId,
      context,
      user: { ...known, ...dropEmpty(input.user) },
      customData: input.customData ?? undefined,
    });
  };
  try {
    after(task);
  } catch {
    void task();
  }
}

function dropEmpty(user: MetaUserInput | undefined): MetaUserInput {
  if (!user) return {};
  return Object.fromEntries(
    Object.entries(user).filter(([, value]) => value),
  ) as MetaUserInput;
}
