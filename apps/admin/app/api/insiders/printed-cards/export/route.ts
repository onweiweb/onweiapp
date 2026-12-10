import { insiderCardQrLink, listPrintedCodesForPrint } from "@onwei/core";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { toCsv } from "../../../../_lib/csv";

// The list for the printer: card number, code and the link the QR opens.
// Codes only, no names or addresses. ?from=N starts at card N and ?to=M stops
// at card M (one batch, or a reprint).
export const GET = defineAdminRoute(
  { permission: "waitlist:view" },
  async ({ request }) => {
    const params = new URL(request.url).searchParams;
    const fromParam = Number(params.get("from"));
    const from = Number.isInteger(fromParam) && fromParam > 0 ? fromParam : 1;
    const toParam = Number(params.get("to"));
    const to =
      Number.isInteger(toParam) && toParam >= from ? toParam : undefined;
    const rows = await listPrintedCodesForPrint(from, to);
    const qr = insiderCardQrLink(
      process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.onwei.in",
    );
    const csv = toCsv([
      ["Card number", "Code", "QR link"],
      ...rows.map((row) => [row.cardNumber, row.code, qr]),
    ]);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="insider-cards-${from}-to-${to ?? "end"}-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  },
);
