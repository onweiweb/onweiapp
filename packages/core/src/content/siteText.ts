import { Prisma, prisma } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import {
  checkSiteText,
  findSiteTextSlot,
  resolveSiteText,
  type SiteTextMap,
  type SiteTextSlot,
} from "./siteTextSlots";
import {
  findSiteLayout,
  isDefaultLayout,
  parseStoredLayout,
  resolveLayout,
  resolveSiteLayouts,
  type ResolvedLayoutEntry,
  type SiteLayoutMap,
  type StoredLayoutEntry,
} from "./siteLayoutSlots";

export interface SiteContent {
  text: SiteTextMap;
  layouts: SiteLayoutMap;
}

/**
 * Everything the storefront needs, in one read. `draft: true` is for preview
 * only. If the tables can't be read, the words and order from the code show.
 */
export async function getSiteContent({
  draft = false,
}: { draft?: boolean } = {}): Promise<SiteContent> {
  try {
    const [textRows, layoutRows] = await Promise.all([
      prisma.siteText.findMany(),
      prisma.siteLayout.findMany(),
    ]);
    return {
      text: resolveSiteText(textRows, { draft }),
      layouts: resolveSiteLayouts(layoutRows, { draft }),
    };
  } catch (error) {
    console.error("[site-text] read failed, showing the original words", error);
    return {
      text: resolveSiteText([]),
      layouts: resolveSiteLayouts([]),
    };
  }
}

/** Rows as stored, for the admin page. */
export async function listSiteContentRows() {
  const [text, layouts] = await Promise.all([
    prisma.siteText.findMany(),
    prisma.siteLayout.findMany(),
  ]);
  return { text, layouts };
}

/** How many spots and lists have a change waiting to be published. */
export async function countSiteContentDrafts(): Promise<number> {
  const [text, layouts] = await Promise.all([
    prisma.siteText.count({ where: { draft: { not: null } } }),
    prisma.siteLayout.count({ where: { draft: { not: Prisma.AnyNull } } }),
  ]);
  return text + layouts;
}

export type SiteContentResult =
  { ok: true; changed: number } | { ok: false; error: string };

export interface SaveSiteContentDraftInput {
  /** key -> new words. The words shoppers see now (or the original) clears the draft. */
  text?: Record<string, string>;
  /** list key -> order and hidden flags. */
  layouts?: Record<string, StoredLayoutEntry[]>;
}

/**
 * Saves changes as drafts. Nothing changes for shoppers until Publish.
 * Everything is checked first, so one bad field saves nothing.
 */
export async function saveSiteContentDraft(
  input: SaveSiteContentDraftInput,
  actor: AuditActor,
): Promise<SiteContentResult> {
  const textEntries = Object.entries(input.text ?? {});
  const layoutEntries = Object.entries(input.layouts ?? {});
  const checked: { key: string; value: string; slot: SiteTextSlot }[] = [];
  for (const [key, raw] of textEntries) {
    const result = checkSiteText(key, raw);
    if (!result.ok) return result;
    checked.push({ key, value: result.value, slot: findSiteTextSlot(key)! });
  }
  for (const [key] of layoutEntries) {
    if (!findSiteLayout(key)) {
      return { ok: false, error: "That list doesn't exist." };
    }
  }

  let changed = 0;
  await prisma.$transaction(async (tx) => {
    for (const { key, value, slot } of checked) {
      const row = await tx.siteText.findUnique({ where: { key } });
      const live = row?.value ?? slot.default;
      const draft = value === live ? null : value;
      if ((row?.draft ?? null) === draft) continue;
      changed += 1;
      if (row) {
        await tx.siteText.update({
          where: { key },
          data: { draft, updatedByStaffId: actor.staffUserId },
        });
      } else {
        await tx.siteText.create({
          data: { key, draft, updatedByStaffId: actor.staffUserId },
        });
      }
    }
    for (const [key, entries] of layoutEntries) {
      const row = await tx.siteLayout.findUnique({ where: { page: key } });
      const wanted = resolveLayout(key, parseStoredLayout(entries));
      const live = resolveLayout(key, parseStoredLayout(row?.sections));
      const same = sameLayout(wanted, live);
      const draft = same ? null : wanted;
      const before = parseStoredLayout(row?.draft);
      if (
        (before === null && draft === null) ||
        (before !== null &&
          draft !== null &&
          sameLayout(resolveLayout(key, before), draft))
      ) {
        continue;
      }
      changed += 1;
      const data = {
        draft: draft
          ? (draft as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        updatedByStaffId: actor.staffUserId,
      };
      if (row) {
        await tx.siteLayout.update({ where: { page: key }, data });
      } else {
        await tx.siteLayout.create({ data: { page: key, ...data } });
      }
    }
  });
  return { ok: true, changed };
}

function sameLayout(
  a: readonly ResolvedLayoutEntry[],
  b: readonly ResolvedLayoutEntry[],
) {
  return (
    a.length === b.length &&
    a.every((e, i) => e.id === b[i]?.id && e.hidden === b[i]?.hidden)
  );
}

/** Throws away every unpublished change. */
export async function discardSiteContentDrafts(
  actor: AuditActor,
): Promise<SiteContentResult> {
  const [text, layouts] = await prisma.$transaction([
    prisma.siteText.updateMany({
      where: { draft: { not: null } },
      data: { draft: null, updatedByStaffId: actor.staffUserId },
    }),
    prisma.siteLayout.updateMany({
      where: { draft: { not: Prisma.AnyNull } },
      data: { draft: Prisma.DbNull, updatedByStaffId: actor.staffUserId },
    }),
  ]);
  await cleanUpEmptyRows();
  return { ok: true, changed: text.count + layouts.count };
}

/** What is live now, as stored in a version. */
interface Snapshot {
  text: Record<string, string>;
  layouts: Record<string, ResolvedLayoutEntry[]>;
}

async function liveSnapshot(tx: Prisma.TransactionClient): Promise<Snapshot> {
  const [textRows, layoutRows] = await Promise.all([
    tx.siteText.findMany({ where: { value: { not: null } } }),
    tx.siteLayout.findMany({ where: { sections: { not: Prisma.AnyNull } } }),
  ]);
  return {
    text: Object.fromEntries(textRows.map((r) => [r.key, r.value as string])),
    layouts: Object.fromEntries(
      layoutRows.map((r) => [
        r.page,
        resolveLayout(r.page, parseStoredLayout(r.sections)),
      ]),
    ),
  };
}

/**
 * Makes every draft live, in one transaction, and records a version so it can
 * be undone. Words equal to the original are stored as "nothing saved".
 */
export async function publishSiteContent(
  actor: AuditActor,
  note?: string,
): Promise<SiteContentResult> {
  const changed = await prisma.$transaction(async (tx) => {
    const [textDrafts, layoutDrafts] = await Promise.all([
      tx.siteText.findMany({ where: { draft: { not: null } } }),
      tx.siteLayout.findMany({ where: { draft: { not: Prisma.AnyNull } } }),
    ]);
    if (textDrafts.length + layoutDrafts.length === 0) return 0;
    for (const row of textDrafts) {
      const slot = findSiteTextSlot(row.key);
      const value =
        !slot || slot.locked || row.draft === slot.default ? null : row.draft;
      await tx.siteText.update({
        where: { key: row.key },
        data: { value, draft: null, updatedByStaffId: actor.staffUserId },
      });
    }
    for (const row of layoutDrafts) {
      const entries = resolveLayout(row.page, parseStoredLayout(row.draft));
      const sections = isDefaultLayout(row.page, entries)
        ? Prisma.DbNull
        : (entries as unknown as Prisma.InputJsonValue);
      await tx.siteLayout.update({
        where: { page: row.page },
        data: {
          sections,
          draft: Prisma.DbNull,
          updatedByStaffId: actor.staffUserId,
        },
      });
    }
    const snapshot = await liveSnapshot(tx);
    const version = await tx.siteContentVersion.create({
      data: {
        staffUserId: actor.staffUserId,
        note: note?.trim().slice(0, 200) || null,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "siteText.publish",
        entityType: "SiteContentVersion",
        entityId: version.id,
        afterState: {
          text: textDrafts.map((r) => ({ key: r.key, draft: r.draft })),
          layouts: layoutDrafts.map((r) => ({ page: r.page, draft: r.draft })),
        },
      },
      tx,
    );
    return textDrafts.length + layoutDrafts.length;
  });
  await cleanUpEmptyRows();
  return { ok: true, changed };
}

/**
 * Puts the site back to a published version: its words and order go live,
 * everything else goes back to the original. Unpublished drafts are dropped.
 * Recorded as a new version, so a restore can be undone too.
 */
export async function restoreSiteContentVersion(
  versionId: string,
  actor: AuditActor,
): Promise<SiteContentResult> {
  const version = await prisma.siteContentVersion.findUnique({
    where: { id: versionId },
  });
  if (!version) return { ok: false, error: "That version doesn't exist." };
  const snap = version.snapshot as unknown as Partial<Snapshot>;
  const text = snap.text ?? {};
  const layouts = snap.layouts ?? {};

  await prisma.$transaction(async (tx) => {
    const before = await liveSnapshot(tx);
    await tx.siteText.updateMany({
      data: { value: null, draft: null, updatedByStaffId: actor.staffUserId },
    });
    await tx.siteLayout.updateMany({
      data: {
        sections: Prisma.DbNull,
        draft: Prisma.DbNull,
        updatedByStaffId: actor.staffUserId,
      },
    });
    for (const [key, value] of Object.entries(text)) {
      const slot = findSiteTextSlot(key);
      if (!slot || slot.locked || typeof value !== "string") continue;
      await tx.siteText.upsert({
        where: { key },
        create: { key, value, updatedByStaffId: actor.staffUserId },
        update: { value, updatedByStaffId: actor.staffUserId },
      });
    }
    for (const [page, entries] of Object.entries(layouts)) {
      if (!findSiteLayout(page)) continue;
      const sections = resolveLayout(
        page,
        parseStoredLayout(entries),
      ) as unknown as Prisma.InputJsonValue;
      await tx.siteLayout.upsert({
        where: { page },
        create: { page, sections, updatedByStaffId: actor.staffUserId },
        update: { sections, updatedByStaffId: actor.staffUserId },
      });
    }
    const after = await liveSnapshot(tx);
    const restored = await tx.siteContentVersion.create({
      data: {
        staffUserId: actor.staffUserId,
        note: `Went back to the version from ${version.createdAt.toISOString()}`,
        snapshot: after as unknown as Prisma.InputJsonValue,
      },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "siteText.restore",
        entityType: "SiteContentVersion",
        entityId: restored.id,
        beforeState: before as unknown as Record<string, unknown>,
        afterState: { restoredFrom: version.id },
      },
      tx,
    );
  });
  await cleanUpEmptyRows();
  return { ok: true, changed: 1 };
}

/** Rows holding nothing are removed, so "nothing saved" stays one shape. */
async function cleanUpEmptyRows() {
  await prisma.siteText.deleteMany({ where: { value: null, draft: null } });
  await prisma.siteLayout.deleteMany({
    where: {
      sections: { equals: Prisma.DbNull },
      draft: { equals: Prisma.DbNull },
    },
  });
}

export interface SiteContentVersionItem {
  id: string;
  createdAt: Date;
  note: string | null;
  staffName: string | null;
  changedCount: number;
}

/** Recent publishes, newest first, for the History tab. */
export async function listSiteContentVersions(
  take = 30,
): Promise<SiteContentVersionItem[]> {
  const versions = await prisma.siteContentVersion.findMany({
    orderBy: { createdAt: "desc" },
    take,
  });
  const staffIds = [
    ...new Set(versions.map((v) => v.staffUserId).filter(Boolean)),
  ] as string[];
  const staff = staffIds.length
    ? await prisma.staffUser.findMany({
        where: { id: { in: staffIds } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return versions.map((v) => {
    const snap = v.snapshot as unknown as Partial<Snapshot>;
    return {
      id: v.id,
      createdAt: v.createdAt,
      note: v.note,
      staffName: v.staffUserId ? (names.get(v.staffUserId) ?? null) : null,
      changedCount:
        Object.keys(snap.text ?? {}).length +
        Object.keys(snap.layouts ?? {}).length,
    };
  });
}
