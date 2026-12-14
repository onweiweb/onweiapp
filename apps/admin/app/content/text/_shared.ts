// Plain shapes passed from the Site text page to its client parts.

export interface TextSpotView {
  key: string;
  section: string;
  label: string;
  help: string | null;
  original: string;
  maxLength: number;
  multiline: boolean;
  locked: string | null;
  /** What shoppers see now. */
  live: string;
  /** A saved change not published yet. */
  draft: string | null;
}

export interface LayoutItemView {
  id: string;
  label: string;
  href: string | null;
  canHide: boolean;
}

export interface LayoutView {
  key: string;
  label: string;
  help: string | null;
  items: LayoutItemView[];
  /** Order and hidden flags shoppers see now. */
  live: { id: string; hidden: boolean }[];
  /** Saved, not published yet. */
  draft: { id: string; hidden: boolean }[] | null;
}

export async function sendJson(
  url: string,
  method: "PUT" | "POST",
  body?: unknown,
): Promise<{ ok: boolean; error?: string; changed?: number; url?: string }> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    return (await response.json()) as {
      ok: boolean;
      error?: string;
      changed?: number;
      url?: string;
    };
  } catch {
    return {
      ok: false,
      error: "Something went wrong. Check your connection and try again.",
    };
  }
}
