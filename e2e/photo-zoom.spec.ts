import { expect, test } from "@playwright/test";

// Product photo zoom (2026-12-10): the viewer opens from the gallery, moves
// between photos and closes, at phone and desktop width. Needs a product with
// photos: set ZOOM_PRODUCT to its slug (dev products may have none).
const SLUG = process.env.ZOOM_PRODUCT;

for (const width of [390, 1440]) {
  test(`photo viewer @ ${width}`, async ({ page }) => {
    test.skip(!SLUG, "Set ZOOM_PRODUCT to a product slug that has photos");
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/product/${SLUG}`);

    const opener =
      width < 768
        ? page.getByRole("button", { name: /Zoom in on photo 1|Zoom in on / })
        : page.getByRole("button", { name: /Zoom in on / });
    await opener.first().click();
    const viewer = page.locator("dialog[open]");
    await expect(viewer).toBeVisible();

    const counter = viewer.locator("p[aria-live]");
    if ((await counter.textContent())?.includes("/")) {
      await page.keyboard.press("ArrowRight");
      await expect(counter).toHaveText(/^2 \//);
    }

    await page.getByRole("button", { name: "Close photos" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
}
