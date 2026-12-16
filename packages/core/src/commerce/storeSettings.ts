import { prisma } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { toMinorUnits } from "../catalog/helpers";

const SINGLETON_ID = "singleton";

/** Shop rules in paise, ready for the pricing engine. */
export interface StoreSettings {
  freeShippingThreshold: number;
  deliveryFee: number;
  codEnabled: boolean;
  codFee: number;
  codMinOrder: number | null;
  codMaxOrder: number | null;
  /** Cash on delivery on pre-orders (codEnabled is normal orders). */
  codPreorderEnabled: boolean;
  /** Part payment: advance online, rest in cash at the door. */
  partCodEnabled: boolean;
  partCodPreorderEnabled: boolean;
  partCodAdvance: number;
  partCodFee: number;
  paymentHoldMinutes: number;
  returnWindowDays: number;
  returnsAllowRefund: boolean;
  returnsAllowExchange: boolean;
  returnSaleItems: boolean;
  returnReasons: string[];
  returnConditionNote: string;
  returnShippingNote: string;
  /** The box sent to the delivery partner, cm, and kg per item with no weight. */
  parcelLengthCm: number;
  parcelWidthCm: number;
  parcelHeightCm: number;
  defaultItemWeightKg: number;
}

type Row = Awaited<ReturnType<typeof prisma.storeSetting.upsert>>;

function toSettings(row: Row): StoreSettings {
  return {
    freeShippingThreshold: toMinorUnits(row.freeShippingThreshold),
    deliveryFee: toMinorUnits(row.deliveryFee),
    codEnabled: row.codEnabled,
    codFee: toMinorUnits(row.codFee),
    codMinOrder: row.codMinOrder ? toMinorUnits(row.codMinOrder) : null,
    codMaxOrder: row.codMaxOrder ? toMinorUnits(row.codMaxOrder) : null,
    codPreorderEnabled: row.codPreorderEnabled,
    partCodEnabled: row.partCodEnabled,
    partCodPreorderEnabled: row.partCodPreorderEnabled,
    partCodAdvance: toMinorUnits(row.partCodAdvance),
    partCodFee: toMinorUnits(row.partCodFee),
    paymentHoldMinutes: row.paymentHoldMinutes,
    returnWindowDays: row.returnWindowDays,
    returnsAllowRefund: row.returnsAllowRefund,
    returnsAllowExchange: row.returnsAllowExchange,
    returnSaleItems: row.returnSaleItems,
    returnReasons: row.returnReasons,
    returnConditionNote: row.returnConditionNote,
    returnShippingNote: row.returnShippingNote,
    parcelLengthCm: Number(row.parcelLengthCm),
    parcelWidthCm: Number(row.parcelWidthCm),
    parcelHeightCm: Number(row.parcelHeightCm),
    defaultItemWeightKg: Number(row.defaultItemWeightKg),
  };
}

// Read on every cart view; an admin change shows within this window
// (updateStoreSettings clears it straight away for its own process).
const CACHE_TTL_MS = 15_000;
let cached: { value: StoreSettings; expiresAt: number } | null = null;

/** Created with sensible defaults the first time it's read. */
export async function getStoreSettings(): Promise<StoreSettings> {
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const row =
    (await prisma.storeSetting.findUnique({ where: { id: SINGLETON_ID } })) ??
    (await prisma.storeSetting.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID },
      update: {},
    }));
  const value = toSettings(row);
  cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

export function clearStoreSettingsCache(): void {
  cached = null;
}

export interface UpdateStoreSettingsInput {
  /** Rupees. */
  freeShippingThreshold?: number;
  deliveryFee?: number;
  codEnabled?: boolean;
  codFee?: number;
  codMinOrder?: number | null;
  codMaxOrder?: number | null;
  codPreorderEnabled?: boolean;
  partCodEnabled?: boolean;
  partCodPreorderEnabled?: boolean;
  partCodAdvance?: number;
  partCodFee?: number;
  paymentHoldMinutes?: number;
  returnWindowDays?: number;
  returnsAllowRefund?: boolean;
  returnsAllowExchange?: boolean;
  returnSaleItems?: boolean;
  returnReasons?: string[];
  returnConditionNote?: string;
  returnShippingNote?: string;
  parcelLengthCm?: number;
  parcelWidthCm?: number;
  parcelHeightCm?: number;
  defaultItemWeightKg?: number;
}

export async function updateStoreSettings(
  input: UpdateStoreSettingsInput,
  actor: AuditActor,
): Promise<StoreSettings> {
  await getStoreSettings();
  const row = await prisma.$transaction(async (tx) => {
    const before = await tx.storeSetting.findUniqueOrThrow({
      where: { id: SINGLETON_ID },
    });
    const after = await tx.storeSetting.update({
      where: { id: SINGLETON_ID },
      data: {
        ...input,
        returnReasons: input.returnReasons
          ?.map((reason) => reason.trim())
          .filter(Boolean),
        updatedByStaffId: actor.staffUserId,
      },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "storeSetting.update",
        entityType: "StoreSetting",
        entityId: SINGLETON_ID,
        beforeState: before,
        afterState: after,
      },
      tx,
    );
    return after;
  });
  cached = null;
  return toSettings(row);
}
