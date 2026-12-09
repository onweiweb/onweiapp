import { prisma } from "@onwei/database";
import type { FaqItem } from "./types";

/**
 * Active FAQs. With a product: that product's own questions, or the general
 * ones (productId null) when it has none (client feedback 2026-12-09).
 */
export async function listFaqs(productId?: string): Promise<FaqItem[]> {
  const read = (where: { productId: string | null }) =>
    prisma.faq.findMany({
      where: { isActive: true, ...where },
      orderBy: { sortOrder: "asc" },
    });
  let faqs = productId ? await read({ productId }) : [];
  if (faqs.length === 0) faqs = await read({ productId: null });

  return faqs.map((faq) => ({
    id: faq.id,
    question: faq.question,
    answer: faq.answer,
  }));
}
