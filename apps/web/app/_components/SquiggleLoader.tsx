// The Onwei squiggle as a loader (owner, 2026-12-10; no Figma frame, picked
// in chat: the squiggle draws itself like a pen line, over and over). The
// outline draws, the fill fades in, then it starts again. With "reduce
// motion" on, it gently pulses instead (globals.css, .squiggle-loader).
// Plain server-safe markup, so loading screens can use it too.
export function SquiggleLoader({
  size = "md",
  label = "Loading",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  /** Read out by screen readers; empty when the loader is decoration. */
  label?: string;
  className?: string;
}) {
  const width = { sm: "w-8", md: "w-14", lg: "w-20" }[size];
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={`inline-block text-onwei-blue ${width} ${className}`}
    >
      <svg
        viewBox="-1 -1 24 19"
        className="squiggle-loader block h-auto w-full overflow-visible"
        fill="none"
      >
        <path
          d="M20.2212 5.12127C19.7403 5.06014 19.232 5.21297 18.8028 5.67451C18.5806 5.91598 18.4223 6.21553 18.1849 6.44477C17.9474 6.67402 17.5761 6.81462 17.29 6.65568C17.0891 6.54258 16.9856 6.31334 16.9338 6.09021C16.8029 5.52474 16.9338 4.93176 17.1408 4.39074C17.3448 3.84972 17.6217 3.33622 17.8013 2.78297C18.1301 1.76513 17.9383 1.07128 17.0525 0.435511C16.3555 -0.0657707 15.4302 -0.212488 14.7575 0.417171C14.1639 0.973471 13.9265 1.80486 13.6221 2.55984C13.0316 4.02089 12.1002 5.34134 10.9222 6.38364C10.3651 6.87575 9.72593 7.31896 8.99235 7.42594C7.15385 7.69492 6.83729 6.09632 7.74741 4.84923C8.02744 4.46716 8.33183 4.06674 8.38967 3.59603C8.50533 2.60569 7.40041 1.82015 6.41115 1.89962C5.42189 1.97909 4.58482 2.63932 3.84516 3.30565C2.26234 4.73308 0.786059 6.38058 0.0677042 8.39182C-0.261035 9.31186 0.658217 11.1305 1.72662 11.1703C2.04622 11.1825 2.34148 11.0113 2.60325 10.8279C2.86198 10.6445 3.10854 10.4459 3.33683 10.2258C3.5773 9.99959 3.80254 9.74895 4.09475 9.59612C4.35348 9.45857 4.6944 9.41578 4.92573 9.59612C5.55886 10.0913 4.64265 11.5401 4.37479 12.0658C3.75993 13.2732 3.7234 14.2666 4.26521 15.5137C4.64874 16.3909 5.59234 17.1184 6.59378 16.9839C7.17516 16.9044 7.68044 16.5438 8.09137 16.125C9.12628 15.0674 9.67723 13.64 10.4138 12.3532C11.1505 11.0663 12.2341 9.81619 13.6921 9.59001C13.8626 9.5625 14.0452 9.55333 14.2065 9.61446C14.5109 9.73061 14.6753 10.0791 14.6753 10.4061C14.6753 10.7332 14.5474 11.0449 14.4196 11.3445C14.1426 11.9986 13.4882 12.9034 13.8504 13.5483C14.1487 14.0801 14.9888 14.34 15.5489 14.2941C16.5381 14.2146 17.3752 13.5544 18.1149 12.8881C19.6977 11.4606 21.174 9.81314 21.8923 7.8019C22.3337 6.56704 21.3475 5.25881 20.2243 5.1121L20.2212 5.12127Z"
          pathLength={1}
          stroke="currentColor"
          strokeWidth="0.9"
          strokeLinejoin="round"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
