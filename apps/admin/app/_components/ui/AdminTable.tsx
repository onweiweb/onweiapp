/**
 * `scroll`: long tables scroll inside their own box (about 12 rows) with the
 * header row pinned, so one long report doesn't push the rest of the page down.
 */
export function AdminTable({
  children,
  scroll = false,
}: {
  children: React.ReactNode;
  scroll?: boolean;
}) {
  return (
    <div
      className={`overflow-x-auto rounded-[20px] border border-onwei-blue/10 ${scroll ? "max-h-[24rem] overflow-y-auto [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-onwei-beige" : ""}`}
    >
      <table className="w-full min-w-max border-collapse bg-onwei-white text-[13px] tabular-nums">
        {children}
      </table>
    </div>
  );
}

export function AdminTableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-onwei-beige bg-onwei-beige/40 text-left font-grotesk uppercase tracking-wide text-onwei-blue">
        {children}
      </tr>
    </thead>
  );
}

export function AdminTableHeaderCell({
  children,
}: {
  children: React.ReactNode;
}) {
  return <th className="px-3 py-2 text-[11px] font-medium">{children}</th>;
}

export function AdminTableRow({ children }: { children: React.ReactNode }) {
  return (
    <tr className="border-b border-onwei-beige/60 last:border-b-0">
      {children}
    </tr>
  );
}

export function AdminTableCell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td className={`px-3 py-1.5 align-middle ${className}`}>{children}</td>
  );
}
