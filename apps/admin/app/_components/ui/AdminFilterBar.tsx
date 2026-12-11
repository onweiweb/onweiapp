import Link from "next/link";
import type { ReactNode } from "react";
import { AdminButton } from "./AdminButton";
import { AdminInput, AdminSelect } from "./AdminInput";
import { FilterAutoSubmit } from "./FilterAutoSubmit";

/**
 * The filter row above every admin list. A plain GET form, so filters live in
 * the page link: they survive a refresh, can be shared, and the pager keeps
 * them. Applying a filter always goes back to page 1 (no `page` field).
 *
 * `keep` holds query values that are not filters but must stay (like `tab`).
 * "Clear filters" shows once any filter is on.
 */
export function AdminFilterBar({
  pathname,
  keep = {},
  active,
  children,
  actions,
}: {
  pathname: string;
  keep?: Record<string, string | undefined>;
  active: boolean;
  children: ReactNode;
  /** Extra buttons at the end of the row, like Download CSV. */
  actions?: ReactNode;
}) {
  const kept = Object.entries(keep).filter((entry): entry is [string, string] =>
    Boolean(entry[1]),
  );
  const clearHref = kept.length
    ? `${pathname}?${new URLSearchParams(kept).toString()}`
    : pathname;

  return (
    <form
      method="get"
      action={pathname}
      role="search"
      className="flex flex-wrap items-end gap-3"
    >
      {kept.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <FilterAutoSubmit />
      {children}
      {/* Dropdowns and dates apply on their own; this is for typed searches. */}
      <AdminButton type="submit" variant="secondary">
        Search
      </AdminButton>
      {active ? (
        <Link
          href={clearHref}
          className="self-end pb-2 text-sm text-onwei-blue underline"
        >
          Clear filters
        </Link>
      ) : null}
      {actions}
    </form>
  );
}

/** Search box for a filter bar. */
export function FilterSearch({
  label,
  name = "q",
  defaultValue,
  placeholder,
}: {
  label: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-onwei-blue">
      {label}
      <AdminInput
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="w-56"
      />
    </label>
  );
}

/** Dropdown for a filter bar. The first option ("All ...") means no filter. */
export function FilterSelect({
  label,
  name,
  defaultValue,
  allLabel,
  options,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-onwei-blue">
      {label}
      <AdminSelect name={name} defaultValue={defaultValue ?? ""}>
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </AdminSelect>
    </label>
  );
}

/** "From" and "to" date boxes for a filter bar (India dates, both optional). */
export function FilterDates({
  label,
  from,
  to,
}: {
  /** What the dates are, like "Placed". Shown as "Placed from" and "to". */
  label: string;
  from?: string;
  to?: string;
}) {
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm text-onwei-blue">
        {label} from
        <AdminInput type="date" name="from" defaultValue={from} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm text-onwei-blue">
        to
        <AdminInput type="date" name="to" defaultValue={to} />
      </label>
    </>
  );
}

/** "12 matching" line under a filter bar. */
export function FilterCount({
  total,
  noun,
}: {
  total: number;
  /** Plural noun, like "orders". */
  noun: string;
}) {
  return (
    <p className="text-sm text-onwei-blue/70">
      {total} {noun} match these filters
    </p>
  );
}
