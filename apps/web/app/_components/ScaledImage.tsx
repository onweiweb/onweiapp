import Image from "next/image";
import type { ComponentProps } from "react";

// next/image renders `width={N}` as a fixed px attribute, which would not
// follow the fluid root unit (1rem tracks viewport width, see globals.css),
// so decorations and logos would stay full size while the layout around them
// shrinks. This sets the same size in rem instead. It only steps in when the
// caller has not sized the image itself (fill, or a w-/h-/size- class).
//
// loading="eager" here means "load even while off screen" (photos in
// sideways rows, where lazy loading never fires). React preloads the first
// ten such photos in the page head at high priority, ahead of the page's own
// scripts, so phones couldn't tap anything for seconds (2026-12-16). They are
// sent at low priority instead, unless the caller says otherwise. A photo
// that must arrive first (the top of the page) uses `priority`.
export default function ScaledImage(props: ComponentProps<typeof Image>) {
  const {
    alt,
    width,
    height,
    fill,
    className = "",
    style,
    ...withPriority
  } = props;
  const rest =
    withPriority.loading === "eager" &&
    !withPriority.priority &&
    !withPriority.preload &&
    withPriority.fetchPriority === undefined
      ? { ...withPriority, fetchPriority: "low" as const }
      : withPriority;
  const hasWidthClass = /(^|\s)(?:[a-z]+:)*(?:w|size)-/.test(className);
  const hasHeightClass = /(^|\s)(?:[a-z]+:)*(?:h|size)-/.test(className);
  const numericWidth = Number(width);

  if (fill || hasWidthClass || hasHeightClass || !numericWidth) {
    return (
      <Image
        {...rest}
        alt={alt}
        width={width}
        height={height}
        fill={fill}
        className={className}
        style={style}
      />
    );
  }

  return (
    <Image
      {...rest}
      alt={alt}
      width={width}
      height={height}
      className={className}
      style={{ width: `${numericWidth / 16}rem`, height: "auto", ...style }}
    />
  );
}
