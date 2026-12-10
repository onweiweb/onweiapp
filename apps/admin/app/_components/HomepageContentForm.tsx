"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminCard, AdminInput, Field, FormBar, useToast } from "./ui";

interface Values {
  moversCount: string;
  homeVideoDesktopUrl: string;
  homeVideoMobileUrl: string;
  collectionVideoDesktopUrl: string;
  collectionVideoMobileUrl: string;
  showFindYourWei: boolean;
}

const VIDEO_FIELDS: Array<{
  key: Exclude<keyof Values, "showFindYourWei">;
  label: string;
  hint: string;
  placeholder: string;
}> = [
  {
    key: "homeVideoDesktopUrl",
    label: "Homepage video for computers (YouTube, wide)",
    hint: "The “Designed to Move and Play” video. A normal YouTube link, plays in a wide 16:9 frame.",
    placeholder: "https://youtu.be/...",
  },
  {
    key: "homeVideoMobileUrl",
    label: "Homepage video for phones (YouTube Short, tall)",
    hint: "A YouTube Shorts link, plays in a tall 9:16 frame. If one of the two is empty, the other is used for both.",
    placeholder: "https://youtube.com/shorts/...",
  },
  {
    key: "collectionVideoDesktopUrl",
    label: "Shop all video for computers (YouTube, wide)",
    hint: "The video under the products on the Shop all page. A normal YouTube link, plays in a wide 16:9 frame.",
    placeholder: "https://youtu.be/...",
  },
  {
    key: "collectionVideoMobileUrl",
    label: "Shop all video for phones (YouTube Short, tall)",
    hint: "A YouTube Shorts link, plays in a tall 9:16 frame. If one of the two is empty, the other is used for both.",
    placeholder: "https://youtube.com/shorts/...",
  },
];

/** The reviews number and the videos on the homepage and Shop all page. */
export function HomepageContentForm({
  initial,
  canManage,
}: {
  initial: Values;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;

  function set(key: Exclude<keyof Values, "showFindYourWei">, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const count = values.moversCount.trim();
    setSaving(true);
    const response = await fetch("/api/content/homepage-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        moversCount: count ? Number(count) : null,
        homeVideoDesktopUrl: values.homeVideoDesktopUrl.trim() || null,
        homeVideoMobileUrl: values.homeVideoMobileUrl.trim() || null,
        collectionVideoDesktopUrl:
          values.collectionVideoDesktopUrl.trim() || null,
        collectionVideoMobileUrl:
          values.collectionVideoMobileUrl.trim() || null,
        showFindYourWei: values.showFindYourWei,
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    setSaving(false);
    if (!data?.ok) {
      toast(data?.error ?? "That didn't save. Try again.", "error");
      return;
    }
    setBaseline(JSON.stringify(values));
    toast("Saved. The site updates in a few seconds.", "success");
    router.refresh();
  }

  const disabled = !canManage || saving;

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title="Reviews number and videos"
          description="The reviews heading on the homepage and Shop all page, the video on each, and the quiz box on Shop all."
          dirty={dirty}
          saving={saving}
          canSave={canManage}
        />
        <Field
          label="Number of happy movers"
          hint="Shows as “Chosen by 1,000+ everyday movers”. Leave empty to show “Chosen by everyday movers”."
        >
          <AdminInput
            type="number"
            min={1}
            inputMode="numeric"
            value={values.moversCount}
            onChange={(e) => set("moversCount", e.target.value)}
            disabled={disabled}
          />
        </Field>
        {VIDEO_FIELDS.map((field) => (
          <Field key={field.key} label={field.label} hint={field.hint}>
            <AdminInput
              value={values[field.key]}
              onChange={(e) => set(field.key, e.target.value)}
              placeholder={field.placeholder}
              disabled={disabled}
            />
          </Field>
        ))}
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={values.showFindYourWei}
              onChange={(e) =>
                setValues((v) => ({ ...v, showFindYourWei: e.target.checked }))
              }
              disabled={disabled}
            />
            Show the “Find your wei” box on the Shop all page
          </label>
          <p className="text-xs text-onwei-blue/70">
            The yellow box with the Start quiz button, under the Shop all video.
            Keep it off until the quiz is ready.
          </p>
        </div>
      </form>
    </AdminCard>
  );
}
