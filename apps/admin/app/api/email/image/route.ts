import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { uploadImageFromForm } from "../../_lib/uploadImageRoute";

// An image used in an uploaded email. JPEG, PNG or GIF only: Outlook and
// older inboxes can't show WebP.
export const POST = defineAdminRoute(
  { permission: "newsletter:manage" },
  async ({ request }) =>
    uploadImageFromForm(request, "email", {
      allowed: ["image/jpeg", "image/png", "image/gif"],
      message: "Emails need JPEG, PNG or GIF images.",
    }),
);
