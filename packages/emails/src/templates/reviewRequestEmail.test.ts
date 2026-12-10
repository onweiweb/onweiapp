import { describe, expect, it } from "vitest";
import { renderReviewRequestEmail } from "./reviewRequestEmail";

describe("review request email", () => {
  const email = renderReviewRequestEmail({
    name: "Asha Rao",
    orderNumber: "ONW9999",
    items: [
      {
        name: "OnWei Flow Pose-itive",
        imageUrl: null,
        reviewUrl: "https://example.test/review?t=abc",
      },
    ],
  });

  it("names the product and greets the customer", () => {
    expect(email.subject).toBe("How's your OnWei Flow Pose-itive?");
    expect(email.html).toContain("Hi Asha");
  });

  it("has a link for each of the five ratings", () => {
    for (const n of [1, 2, 3, 4, 5])
      expect(email.html).toContain(`review?t=abc&amp;rating=${n}`);
  });
});
