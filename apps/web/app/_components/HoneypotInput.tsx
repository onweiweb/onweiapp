import type { InputHTMLAttributes } from "react";
import { HONEYPOT_FIELD } from "../../lib/honeypot";

/** Hidden field real visitors never see or fill. Bots that fill it are dropped. */
export function HoneypotInput(
  props: Pick<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> = {},
) {
  return (
    <input
      {...props}
      name={HONEYPOT_FIELD}
      type="text"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-form-type="other"
      className="absolute left-[-624.9375rem] h-0 w-0 opacity-0"
    />
  );
}
