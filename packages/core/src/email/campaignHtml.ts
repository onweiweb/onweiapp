import {
  campaignImageSources,
  campaignPlainText,
  cleanCampaignHtml,
  mergeFieldsIn,
  rewriteCampaignImages,
} from "@onwei/emails";
import {
  EMAIL_CLIP_BYTES,
  EMAIL_MERGE_FIELDS,
  type EmailHtmlCheck,
  type EmailKind,
} from "./campaignShared";

const KNOWN_FIELDS = new Set<string>(EMAIL_MERGE_FIELDS.map((f) => f.field));

function list(items: string[], max = 5): string {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

/**
 * Makes an uploaded email ready to save: unsafe parts removed, images
 * pointed at the uploaded copies (`images`: file name to https address),
 * then checked. Pure, so it's easy to test.
 */
export function prepareCampaignHtml(input: {
  html: string;
  images: Record<string, string>;
  kind: EmailKind;
  subject?: string;
}): { html: string; check: EmailHtmlCheck } {
  const cleaned = cleanCampaignHtml(input.html);
  const html = rewriteCampaignImages(cleaned.html, input.images);
  const problems: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];

  const text = campaignPlainText(html);
  const sources = campaignImageSources(html);
  if (!text && sources.length === 0) {
    problems.push("The file looks empty. Check you picked the right one.");
  }

  const fields = [
    ...mergeFieldsIn(html),
    ...mergeFieldsIn(input.subject ?? ""),
  ];
  const unknown = [...new Set(fields.filter((f) => !KNOWN_FIELDS.has(f)))];
  if (unknown.length) {
    problems.push(
      `${list(unknown.map((f) => `{{${f}}}`))} can't be filled in. Use only {{first_name}}, {{full_name}}, {{insider_code}} or {{unsubscribe_url}}.`,
    );
  }

  const missing = sources.filter((s) => !/^(https?:|data:|cid:)/i.test(s));
  if (missing.length) {
    problems.push(
      `These images aren't uploaded yet: ${list(missing)}. Add them under Images, with the same file names.`,
    );
  }
  const plainHttp = sources.filter((s) => /^http:/i.test(s));
  if (plainHttp.length) {
    warnings.push(
      `Some images start with http:// instead of https:// (${list(plainHttp, 2)}). Some inboxes won't show them.`,
    );
  }
  const embedded = sources.filter((s) => /^(data|cid):/i.test(s));
  if (embedded.length) {
    warnings.push(
      `${embedded.length === 1 ? "An image is" : `${embedded.length} images are`} built into the file (data: or cid:). Gmail doesn't show those. Upload them as image files instead.`,
    );
  }

  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = imgTags.filter((tag) => !/\balt\s*=/i.test(tag)).length;
  if (noAlt) {
    warnings.push(
      `${noAlt === 1 ? "1 image has" : `${noAlt} images have`} no description (alt text). People with images turned off see nothing there.`,
    );
  }

  const hrefs = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)].map(
    (m) => m[2]!.trim(),
  );
  if (hrefs.some((h) => /^http:/i.test(h))) {
    warnings.push("Some links start with http://. Use https:// instead.");
  }
  if (hrefs.some((h) => h === "" || h === "#")) {
    warnings.push("Some links go nowhere (empty or #). Check every button.");
  }

  const bytes = new TextEncoder().encode(html).length;
  if (bytes > EMAIL_CLIP_BYTES) {
    warnings.push(
      `The email is ${Math.round(bytes / 1000)}KB. Gmail cuts emails over about 100KB and shows "View entire message", which hides the end (and the unsubscribe link). Ask the AI to make it smaller.`,
    );
  }

  if (cleaned.removed.length) {
    notes.push(
      `Removed because emails can't use them: ${cleaned.removed.join(", ")}.`,
    );
  }
  if (input.kind === "MARKETING" && !fields.includes("unsubscribe_url")) {
    notes.push(
      "There's no {{unsubscribe_url}} link, so we'll add a small unsubscribe line at the bottom.",
    );
  }
  if (fields.includes("insider_code")) {
    notes.push(
      "Uses {{insider_code}}, so only people with an Insider code get it.",
    );
  }

  return {
    html,
    check: {
      problems,
      warnings,
      notes,
      sizeKb: Math.max(1, Math.round(bytes / 1000)),
    },
  };
}
