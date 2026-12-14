import sanitizeHtml from "sanitize-html";
import { BLUE, BODY_FONT, escapeHtml } from "./layout";
import type { RenderedEmail } from "./otpEmail";

/**
 * Emails designed outside (owner, 2026-12-14): staff upload a finished HTML
 * email and send it from admin Email. Their design is kept as it is (tables,
 * inline styles, <style> blocks); only what is unsafe or can't work in an
 * inbox is removed. Merge fields such as {{first_name}} are filled per
 * person at send time.
 */

/** Tags removed with everything inside them. */
const REMOVED_TAGS = [
  "script",
  "noscript",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "base",
  "link",
  "svg",
  "video",
  "audio",
  "canvas",
] as const;

/** What a tag is called in the "removed" note staff see. */
const REMOVED_NAMES: Record<string, string> = {
  script: "scripts",
  noscript: "scripts",
  iframe: "embedded pages or videos",
  frame: "embedded pages or videos",
  frameset: "embedded pages or videos",
  object: "embedded pages or videos",
  embed: "embedded pages or videos",
  applet: "embedded pages or videos",
  form: "forms",
  input: "forms",
  button: "forms",
  textarea: "forms",
  select: "forms",
  option: "forms",
  base: "page settings (base, link tags)",
  link: "page settings (base, link tags)",
  svg: "SVG drawings (most inboxes don't show them, use PNG)",
  video: "videos (inboxes can't play them, use a photo that links to it)",
  audio: "audio",
  canvas: "drawings",
};

export interface CleanedCampaignHtml {
  html: string;
  /** Plain names of what was taken out, e.g. "scripts". */
  removed: string[];
}

/** Takes out anything unsafe or unusable in an email, keeps the design. */
export function cleanCampaignHtml(raw: string): CleanedCampaignHtml {
  const removed = new Set<string>();
  const html = sanitizeHtml(raw, {
    allowedTags: false,
    allowedAttributes: false,
    // <style> is needed by most email designs; scripts are removed below.
    allowVulnerableTags: true,
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src", "background", "action"],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => {
      if ((REMOVED_TAGS as readonly string[]).includes(frame.tag)) {
        removed.add(REMOVED_NAMES[frame.tag] ?? frame.tag);
        return true;
      }
      return false;
    },
    transformTags: {
      "*": (tagName, attribs) => {
        const kept: Record<string, string> = {};
        for (const [name, value] of Object.entries(attribs)) {
          if (/^on/i.test(name)) {
            removed.add("click and load actions (on... attributes)");
            continue;
          }
          if (
            name.toLowerCase() === "style" &&
            /expression\s*\(|javascript:/i.test(value)
          ) {
            removed.add("unsafe styles");
            continue;
          }
          kept[name] = value;
        }
        return { tagName, attribs: kept };
      },
    },
  }).trim();
  return { html, removed: [...removed] };
}

// ---------- Merge fields ----------

export const CAMPAIGN_MERGE_FIELDS = [
  "first_name",
  "full_name",
  "insider_code",
  "unsubscribe_url",
] as const;
export type CampaignMergeField = (typeof CAMPAIGN_MERGE_FIELDS)[number];

const FIELD_PATTERN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/** Every {{name}} used in the email, in order, without repeats. */
export function mergeFieldsIn(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(FIELD_PATTERN)) found.add(match[1]!);
  return [...found];
}

/** Puts each person's values in. Unknown names are left as they are. */
export function fillMergeFields(
  html: string,
  values: Partial<Record<CampaignMergeField, string>>,
  escape: (value: string) => string = escapeHtml,
): string {
  return html.replace(FIELD_PATTERN, (match, name: string) => {
    const value = values[name as CampaignMergeField];
    return value === undefined ? match : escape(value);
  });
}

// ---------- Images ----------

const SRC_ATTR = /\b(src|background)\s*=\s*(["'])(.*?)\2/gi;
const CSS_URL = /url\(\s*(["']?)(.*?)\1\s*\)/gi;

/** Every image address in the email: src, background and CSS url(). */
export function campaignImageSources(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(SRC_ATTR)) found.add(match[3]!.trim());
  for (const match of html.matchAll(CSS_URL)) found.add(match[2]!.trim());
  found.delete("");
  return [...found];
}

/** "images/Hero Photo.PNG?v=2" -> "hero photo.png" */
export function imageFileKey(source: string): string {
  const path = source.split(/[?#]/)[0] ?? "";
  let name = path.split(/[\\/]/).pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep as is
  }
  return name.trim().toLowerCase();
}

function isWebAddress(source: string): boolean {
  return /^https?:\/\//i.test(source) || /^(data|cid):/i.test(source);
}

/**
 * Points image addresses that aren't web links (e.g. "hero.png" or
 * "images/hero.png") at the uploaded copies, matched by file name.
 * `uploaded` maps a file name (any case) to its public https address.
 */
export function rewriteCampaignImages(
  html: string,
  uploaded: Record<string, string>,
): string {
  const byName = new Map(
    Object.entries(uploaded).map(([name, url]) => [imageFileKey(name), url]),
  );
  const swap = (source: string) => {
    if (isWebAddress(source.trim())) return null;
    return byName.get(imageFileKey(source)) ?? null;
  };
  return html
    .replace(SRC_ATTR, (match, attr: string, quote: string, source: string) => {
      const url = swap(source);
      return url ? `${attr}=${quote}${url}${quote}` : match;
    })
    .replace(CSS_URL, (match, quote: string, source: string) => {
      const url = swap(source);
      return url ? `url(${quote}${url}${quote})` : match;
    });
}

// ---------- Rendering ----------

/** The email as plain text, for inboxes that don't show HTML. */
export function campaignPlainText(html: string): string {
  return sanitizeHtml(
    html
      .replace(/<head[\s\S]*?<\/head>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<\/(p|h[1-6]|li|tr|div)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(
        /<a [^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
        (_m, href: string, label: string) => {
          const words = label.replace(/<[^>]+>/g, "").trim();
          return words ? `${words} (${href})` : href;
        },
      ),
    { allowedTags: [], allowedAttributes: {} },
  )
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function unsubscribeFooter(url: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:16px 12px 24px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${BLUE};">You get this because you signed up for Onwei news. <a href="${escapeHtml(url)}" style="color:${BLUE};">Unsubscribe</a></td></tr></table>`;
}

function preheaderBlock(text: string): string {
  // Spaces after the text stop inboxes pulling body words into the preview.
  return `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(text)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>`;
}

/** Wraps a bare fragment in a full page, so every email has a body. */
function asDocument(html: string, subject: string): string {
  if (/<body[\s>]/i.test(html)) {
    return /^\s*<!doctype/i.test(html) ? html : `<!DOCTYPE html>${html}`;
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head><body style="margin:0;padding:0;">${html}</body></html>`;
}

function afterBodyOpen(html: string, insert: string): string {
  const match = /<body[^>]*>/i.exec(html);
  if (!match) return insert + html;
  const at = match.index + match[0].length;
  return html.slice(0, at) + insert + html.slice(at);
}

function beforeBodyClose(html: string, insert: string): string {
  const at = html.search(/<\/body>/i);
  return at === -1
    ? html + insert
    : html.slice(0, at) + insert + html.slice(at);
}

export interface CampaignEmailInput {
  subject: string;
  preheader: string;
  /** Cleaned HTML (cleanCampaignHtml), merge fields still in place. */
  html: string;
  values: Partial<Record<CampaignMergeField, string>>;
  /** Offers and news get the unsubscribe headers and, if missing, a footer. */
  marketing: boolean;
  unsubscribeUrl: string;
  oneClickUnsubscribeUrl: string;
}

export function renderCampaignEmail(input: CampaignEmailInput): RenderedEmail {
  const values = { ...input.values, unsubscribe_url: input.unsubscribeUrl };
  const hasOwnLink = mergeFieldsIn(input.html).includes("unsubscribe_url");
  const document = asDocument(input.html, input.subject);
  let html = document;
  if (input.preheader.trim()) {
    html = afterBodyOpen(html, preheaderBlock(input.preheader.trim()));
  }
  if (input.marketing && !hasOwnLink) {
    html = beforeBodyClose(html, unsubscribeFooter(input.unsubscribeUrl));
  }
  html = fillMergeFields(html, values);
  const subject = fillMergeFields(input.subject, values, (v) => v);
  const text = [
    campaignPlainText(fillMergeFields(document, values)),
    ...(input.marketing ? ["", `Unsubscribe: ${input.unsubscribeUrl}`] : []),
  ].join("\n");
  return {
    subject,
    html,
    text,
    ...(input.marketing
      ? {
          headers: {
            "List-Unsubscribe": `<${input.oneClickUnsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }
      : {}),
  };
}
