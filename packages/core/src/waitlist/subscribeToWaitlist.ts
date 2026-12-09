import { prisma } from "@onwei/database";
import { isValidEmail } from "../validation/email";
import { validatePhone } from "../validation/phone";
import { getSiteSetting } from "../settings/siteSetting";
import { assignInsiderCode } from "../insiders/insiderCode";
import { getEffectiveJoinMode } from "../insiders/applications";
import type {
  SubscribeToWaitlistInput,
  SubscribeToWaitlistResult,
} from "./types";

function clampMovementFlex(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)));
}

export async function subscribeToWaitlist(
  input: SubscribeToWaitlistInput,
): Promise<SubscribeToWaitlistResult> {
  // Invite-only: new people come in through an Insider's number or an
  // application (insiders/applications.ts), not the open form.
  if ((await getEffectiveJoinMode()) === "INVITE_OR_APPLY")
    return { ok: false, reason: "INVITE_ONLY" };
  const fullName = input.fullName.trim();
  if (fullName.length < 2) return { ok: false, reason: "INVALID_NAME" };

  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) return { ok: false, reason: "INVALID_EMAIL" };

  const { allowInternationalPhone } = await getSiteSetting();
  const phoneResult = validatePhone(input.phone, {
    allowInternational: allowInternationalPhone,
  });
  if (!phoneResult.valid || !phoneResult.e164) {
    return { ok: false, reason: "INVALID_PHONE" };
  }
  const phone = phoneResult.e164;

  const [existingEmail, existingPhone] = await Promise.all([
    prisma.waitlistEntry.findUnique({ where: { email } }),
    prisma.waitlistEntry.findUnique({ where: { phone } }),
  ]);

  // Same person resubmitting the identical pair reads as "already joined,"
  // not an error, only a genuine collision (one field matches a different
  // person's row) is rejected.
  if (existingEmail && existingEmail.id === existingPhone?.id) {
    // Applied while Insiders was invite-only, now joining through the open
    // form: let them in, instead of "already on the list" while they wait
    // unseen in Applications. A rejected person stays rejected.
    if (existingEmail.status === "APPLIED")
      return approveOpenFormApplicant(existingEmail);
    return { ok: true, alreadyJoined: true };
  }
  if (existingEmail) return { ok: false, reason: "DUPLICATE_EMAIL" };
  if (existingPhone) return { ok: false, reason: "DUPLICATE_PHONE" };

  const created = await prisma.waitlistEntry.create({
    data: {
      fullName,
      email,
      phone,
      movementFlex: clampMovementFlex(input.movementFlex),
      source: input.source ?? null,
      consentVersion: input.consentVersion,
      ipAddress: input.ipAddress ?? null,
      country: input.geo?.country ?? null,
      region: input.geo?.region ?? null,
      city: input.geo?.city ?? null,
      referrerHost: input.attribution?.referrerHost ?? null,
      utmSource: input.attribution?.utmSource ?? null,
      utmMedium: input.attribution?.utmMedium ?? null,
      utmCampaign: input.attribution?.utmCampaign ?? null,
      utmContent: input.attribution?.utmContent ?? null,
    },
  });

  // Every Insider gets a code at signup. A failure here must not fail the
  // signup: the admin Insiders page fills in any missing codes.
  let insiderCode: string | null = null;
  try {
    insiderCode = await assignInsiderCode(created.id);
  } catch (error) {
    console.error("[waitlist] insider code assignment failed", error);
  }

  return {
    ok: true,
    alreadyJoined: false,
    entryId: created.id,
    fullName,
    email,
    phone,
    insiderCode,
  };
}

async function approveOpenFormApplicant(entry: {
  id: string;
  fullName: string;
  email: string;
  phone: string;
}): Promise<SubscribeToWaitlistResult> {
  const approved = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.waitlistEntry.updateMany({
        where: { id: entry.id, status: "APPLIED" },
        data: { status: "APPROVED", reviewedAt: new Date() },
      });
      if (claimed.count === 0) return false;
      await tx.auditLog.create({
        data: {
          actorType: "SYSTEM",
          action: "insider.application.open_form_join",
          entityType: "WaitlistEntry",
          entityId: entry.id,
          beforeState: { status: "APPLIED" },
          afterState: { status: "APPROVED" },
        },
      });
      return true;
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
  // Staff approved or rejected it a moment ago: nothing new to welcome.
  if (!approved) return { ok: true, alreadyJoined: true };

  let insiderCode: string | null = null;
  try {
    insiderCode = await assignInsiderCode(entry.id);
  } catch (error) {
    console.error("[waitlist] insider code assignment failed", error);
  }
  return {
    ok: true,
    alreadyJoined: false,
    entryId: entry.id,
    fullName: entry.fullName,
    email: entry.email,
    phone: entry.phone,
    insiderCode,
  };
}
