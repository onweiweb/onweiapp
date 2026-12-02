import { AdminButton } from "./AdminButton";

/**
 * Top of an edit form: what it edits on the left, Save on the right. Stays
 * pinned to the top of the screen while the form scrolls, so Save is always
 * in view. Put it first inside the form's AdminCard (it bleeds to the card's
 * edges), or pass `standalone` for a form made of several cards: it is then
 * its own bar above them. Save is a submit button unless `onSave` is given.
 */
export function FormBar({
  title,
  description,
  dirty,
  saving,
  canSave = true,
  onSave,
  saveLabel = "Save",
  actions,
  standalone = false,
  className = "",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Something changed since the last save. Save stays off until it has. */
  dirty: boolean;
  saving: boolean;
  /** False hides Save (staff who can only look). */
  canSave?: boolean;
  onSave?: () => void;
  saveLabel?: string;
  /** Extra buttons shown before Save, e.g. "Send a test". */
  actions?: React.ReactNode;
  /** Own bar above several cards, instead of the top of one card. */
  standalone?: boolean;
  /** Layout classes, e.g. a grid span. It must sit directly in the tall
   * container, not in a wrapper, or it can't stay pinned. */
  className?: string;
}) {
  return (
    <div
      className={`sticky z-20 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 bg-onwei-white px-5 py-4 ${
        standalone
          ? "top-2 rounded-[20px] border border-onwei-beige shadow-sm"
          : "top-0 -mx-5 -mt-5 mb-1 rounded-t-[20px] border-b border-onwei-blue/10"
      } ${className}`}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-lg font-semibold text-onwei-blue">{title}</h2>
        {description ? (
          <p className="max-w-2xl text-sm text-onwei-blue/70">{description}</p>
        ) : null}
      </div>
      {canSave || actions ? (
        <div className="flex flex-wrap items-center gap-3">
          {canSave && dirty && !saving ? (
            <span className="text-xs text-onwei-blue/60">Unsaved changes</span>
          ) : null}
          {actions}
          {canSave ? (
            <AdminButton
              type={onSave ? "button" : "submit"}
              onClick={onSave}
              disabled={!dirty || saving}
            >
              {saving ? "Saving..." : saveLabel}
            </AdminButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
