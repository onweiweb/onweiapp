"use client";

import { useEffect, useRef, useState } from "react";
import Image from "@/_components/ScaledImage";

/**
 * Poster first. On computers the video starts by itself, muted and looping,
 * once it scrolls near the screen (owner, 2026-12-11; browsers only allow
 * muted autoplay), so nothing from YouTube loads for visitors who never get
 * there. Phones keep the play button, to save mobile data.
 * Visitors who ask for less motion get the play button instead. `embedUrl` is
 * built on the server from the link in admin (youtubeEmbedUrl in core); null
 * shows the poster alone, with no play button.
 */

/** The same video, muted and looping, for autoplay. */
function mutedLoopUrl(embedUrl: string): string {
  const url = new URL(embedUrl);
  const id = url.pathname.split("/").pop() ?? "";
  url.searchParams.set("autoplay", "1");
  url.searchParams.set("mute", "1");
  url.searchParams.set("loop", "1");
  // YouTube only loops a single video when it is also its own playlist.
  url.searchParams.set("playlist", id);
  return url.toString();
}
export function YouTubeVideo({
  embedUrl,
  poster,
  posterAlt,
  title,
  className,
  sizes,
  posterClassName = "object-center",
}: {
  embedUrl: string | null;
  poster: string;
  posterAlt: string;
  title: string;
  className: string;
  sizes: string;
  /** Where the cover photo is anchored when cropped (admin Site photos). */
  posterClassName?: string;
}) {
  // "tap": started by the visitor, with sound. "auto": muted autoplay.
  const [playing, setPlaying] = useState<false | "tap" | "auto">(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = box.current;
    if (!embedUrl || !element || playing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Computers only: on phones a looping video used about 4MB of mobile
    // data in its first seconds (owner, 2026-12-11), so phones tap to play.
    if (!window.matchMedia("(min-width: 48rem)").matches) return;
    // A copy hidden at this width (desktop or phone version) never
    // intersects, so only the visible one loads.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPlaying((current) => current || "auto");
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [embedUrl, playing]);

  return (
    <div ref={box} className={`relative w-full overflow-hidden ${className}`}>
      {playing && embedUrl ? (
        <iframe
          src={playing === "auto" ? mutedLoopUrl(embedUrl) : embedUrl}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <>
          <Image
            src={poster}
            alt={posterAlt}
            fill
            sizes={sizes}
            className={`object-cover ${posterClassName}`}
          />
          {embedUrl ? (
            <button
              type="button"
              onClick={() => setPlaying("tap")}
              aria-label={`Play video: ${title}`}
              className="absolute inset-0 flex cursor-pointer items-center justify-center"
            >
              <Image
                src="/images/showcase/play-pause.svg"
                alt=""
                width={98}
                height={114}
                aria-hidden
                className="h-[4.4375rem] w-[3.8125rem] desk:h-[7.125rem] desk:w-[6.125rem]"
              />
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
