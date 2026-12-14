"use client";

import { usePathname } from "next/navigation";

/** Posts the current page so Exit lands back on it, as shoppers see it. */
export function PreviewExitForm() {
  const pathname = usePathname();
  return (
    <form method="post" action="/api/preview/exit">
      <input type="hidden" name="to" value={pathname || "/"} />
      <button
        type="submit"
        data-no-loader
        className="rounded-full bg-white px-3 py-1 text-[#111] underline-offset-2"
      >
        Exit preview
      </button>
    </form>
  );
}
