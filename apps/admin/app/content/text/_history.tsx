"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdminButton,
  AdminCard,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  useConfirm,
  useToast,
} from "../../_components/ui";
import { sendJson } from "./_shared";

export interface VersionView {
  id: string;
  when: string;
  who: string;
  note: string | null;
  changedCount: number;
}

/** Every publish, newest first, each with "Go back to this". */
export function SiteTextHistory({
  versions,
  canManage,
}: {
  versions: VersionView[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);

  async function restore(version: VersionView) {
    const ok = await confirm({
      title: "Go back to this version?",
      message: `The site's words and menus go back to how they were on ${version.when}. Unpublished drafts are thrown away. This is saved as a new version, so you can undo it the same way.`,
      confirmLabel: "Go back",
    });
    if (!ok) return;
    setBusy(version.id);
    const result = await sendJson("/api/content/site-text/restore", "POST", {
      versionId: version.id,
    });
    setBusy(null);
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast("Done. The site updates in a few seconds.", "success");
    router.refresh();
  }

  if (versions.length === 0) {
    return (
      <EmptyState
        title="Nothing published yet"
        description="Each time you press Publish, the site's words are saved here so you can go back to them."
      />
    );
  }

  return (
    <AdminCard className="flex flex-col gap-3">
      <p className="text-sm text-onwei-blue/70">
        The last 30 publishes. The top one is what shoppers see now.
      </p>
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>When</AdminTableHeaderCell>
          <AdminTableHeaderCell>Who</AdminTableHeaderCell>
          <AdminTableHeaderCell>
            Lines and menus changed from the original
          </AdminTableHeaderCell>
          <AdminTableHeaderCell>Note</AdminTableHeaderCell>
          <AdminTableHeaderCell>{""}</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {versions.map((version, index) => (
            <AdminTableRow key={version.id}>
              <AdminTableCell>{version.when}</AdminTableCell>
              <AdminTableCell>{version.who}</AdminTableCell>
              <AdminTableCell>{version.changedCount}</AdminTableCell>
              <AdminTableCell>{version.note ?? ""}</AdminTableCell>
              <AdminTableCell>
                {index === 0 ? (
                  <span className="text-xs text-onwei-blue/60">Live now</span>
                ) : canManage ? (
                  <AdminButton
                    type="button"
                    variant="secondary"
                    onClick={() => void restore(version)}
                    disabled={busy !== null}
                  >
                    {busy === version.id ? "Going back..." : "Go back to this"}
                  </AdminButton>
                ) : null}
              </AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
    </AdminCard>
  );
}
