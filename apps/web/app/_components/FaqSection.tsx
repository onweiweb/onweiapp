"use client";

import { useState } from "react";
import type { FaqItem } from "@onwei/core";
import { Accordion, AccordionItem } from "./Accordion";
import { CTA_PILL, CtaLink } from "./CtaLink";

const VIEW_ALL_CLASSES = "bg-onwei-white text-onwei-blue desk:w-[13.9375rem]";

// Figma PDP (frame "PDP_draft 2", node 759:3281 "Ingredient" / "frequently
// asked questions"), a purple band with white rows; the Contact Us frame
// (1189:6080) reuses it. Rows come from `listFaqs`, real, CMS-editable
// answers instead of the literal placeholder Q&A in Figma. The first row
// opens by default, as drawn.
//
// `expandAfter`: show only that many rows and turn "view all" into a button
// that reveals the rest in place. Without it, "view all" links to the FAQs
// page (/faqs, owner 2026-12-23). `page`: the FAQs page itself, the heading
// is the page's h1 and there is no "view all".
export function FaqSection({
  faqs,
  expandAfter,
  page = false,
}: {
  faqs: FaqItem[];
  expandAfter?: number;
  page?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  if (faqs.length === 0) return null;

  const canExpand = expandAfter !== undefined && faqs.length > expandAfter;
  const visible = canExpand && !showAll ? faqs.slice(0, expandAfter) : faqs;

  return (
    <section className="flex flex-col items-center bg-onwei-purple px-3 py-14 desk:px-24 desk:py-24">
      <div className="flex w-full max-w-[90rem] flex-col gap-10 desk:flex-row desk:items-start desk:justify-between">
        <div className="flex flex-col items-start gap-12 desk:flex-1">
          {(() => {
            const Heading = page ? "h1" : "p";
            return (
              <Heading className="font-display text-[2.5rem] font-bold uppercase leading-[0.9] text-onwei-white desk:w-[24.0625rem] desk:text-display-md">
                frequently asked questions
              </Heading>
            );
          })()}
          {page ? null : expandAfter === undefined ? (
            <CtaLink href="/faqs" className={VIEW_ALL_CLASSES}>
              view all
            </CtaLink>
          ) : canExpand ? (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
              className={`${CTA_PILL} ${VIEW_ALL_CLASSES}`}
            >
              {showAll ? "show fewer" : "view all"}
            </button>
          ) : null}
        </div>

        <div className="w-full desk:w-[41.875rem]">
          <Accordion>
            {visible.map((faq, index) => (
              <AccordionItem
                key={faq.id}
                id={`faq-${faq.id}`}
                title={faq.question}
                tone="light"
                defaultOpen={index === 0}
              >
                <p className="whitespace-pre-line">{faq.answer}</p>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
