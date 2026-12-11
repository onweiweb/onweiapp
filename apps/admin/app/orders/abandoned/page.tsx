import { redirect } from "next/navigation";

// Unpaid checkouts are a tab on Orders now (owner, 2026-12-11).
export default function AbandonedCheckoutsPage() {
  redirect("/orders?tab=unpaid");
}
