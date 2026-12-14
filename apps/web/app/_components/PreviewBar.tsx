import { draftMode } from "next/headers";
import { PreviewExitForm } from "./PreviewExitForm";

/**
 * Shown only to staff previewing unpublished Site text (admin "Preview").
 * Plain on purpose: it's a tool, not part of the Figma design.
 */
export async function PreviewBar() {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-[100] flex flex-wrap items-center justify-center gap-3 bg-[#111] px-4 py-2 font-grotesk text-[length:max(0.875rem,13px)] text-white"
    >
      <span>
        Preview: you&apos;re seeing changes that aren&apos;t live yet.
      </span>
      <PreviewExitForm />
    </div>
  );
}
