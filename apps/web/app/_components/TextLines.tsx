import { Fragment } from "react";

/**
 * Words from admin Site text with their line breaks ("\n") drawn as <br />,
 * the same markup the page had when the words were written in code.
 */
export function TextLines({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 ? <br /> : null}
          {line}
        </Fragment>
      ))}
    </>
  );
}
