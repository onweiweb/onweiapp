import { resolveSitePhotos } from "@onwei/core";
import { cachedSitePhotos } from "../../../lib/cachedCatalog";
import { focusClass } from "../SitePhoto";
import { PreorderPopup } from "./PreorderPopup";

// Reads the pop-up's photo (admin Site photos) on the server and hands it to
// the pop-up, which runs in the browser. In a Suspense boundary in the root
// layout, so no page waits for it.
export async function PreorderPopupSlot() {
  const photos = await cachedSitePhotos().catch(() => null);
  // A photo list cached before this spot existed has no entry for it: use the
  // original photo then.
  const photo =
    photos?.["preorder.popup"] ?? resolveSitePhotos([])["preorder.popup"];
  return (
    <PreorderPopup
      photo={{
        src: photo.src,
        alt: photo.alt,
        focusClass: focusClass(photo),
      }}
    />
  );
}
