import { buildMetaCatalog, metaCatalogCsv } from "@onwei/core";
import { SITE_URL } from "../../../lib/seo/siteUrl";

// Product list for Meta Commerce Manager (catalog ads, retargeting, shopping
// tags). Commerce Manager reads this link on a schedule; it is rebuilt at
// most once an hour, so lap prices and stock follow within the hour.
export const revalidate = 3600;

export async function GET() {
  const { rows } = await buildMetaCatalog(SITE_URL);
  return new Response(metaCatalogCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'inline; filename="onwei-meta-catalog.csv"',
    },
  });
}
