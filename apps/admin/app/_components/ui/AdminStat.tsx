import Link from "next/link";
import type { ReactNode } from "react";
import { AdminCard } from "./AdminCard";

/** A number card (dashboard, Orders). With `href`, the whole card is a link. */
export function AdminStat({
  label,
  value,
  note,
  href,
  tone = "plain",
}: {
  label: string;
  value: ReactNode;
  note?: string;
  href?: string;
  /** "alert" outlines the card when the number needs someone's attention. */
  tone?: "plain" | "alert";
}) {
  const card = (
    <AdminCard
      className={`h-full !rounded-[20px] !p-4 ${tone === "alert" ? "!border-onwei-black" : ""} ${href ? "transition-colors hover:border-onwei-purple" : ""}`}
    >
      <p className="text-xs uppercase tracking-wide text-onwei-blue/70">
        {label}
      </p>
      <p className="text-2xl font-semibold">{value}</p>
      {note ? <p className="text-xs text-onwei-blue/70">{note}</p> : null}
    </AdminCard>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {card}
    </Link>
  ) : (
    card
  );
}
