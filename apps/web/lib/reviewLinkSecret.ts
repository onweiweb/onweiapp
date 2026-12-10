/** Signs the review links in the "how's it going?" email (server only). */
export function reviewLinkSecret(): string | null {
  return (
    process.env.REVIEW_LINK_SECRET || process.env.SESSION_JWT_SECRET || null
  );
}
