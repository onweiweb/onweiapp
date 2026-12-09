import {
  hasBulletMarker,
  splitLead,
  splitPoints,
} from "@onwei/core/product-page";

// A lead written as "Heading- text" or "Label: text" shows as "Heading:";
// one written as a short first sentence keeps its own full stop.
function Line({ line }: { line: string }) {
  const { lead, rest } = splitLead(line, hasBulletMarker(line));
  return lead ? (
    <>
      <span className="font-semibold">
        {/[.!?]$/.test(lead) ? `${lead} ` : `${lead}: `}
      </span>
      {rest}
    </>
  ) : (
    <>{rest}</>
  );
}

/** Description: one bullet per line, a "Heading- text" lead in bold. */
export function BulletText({ text }: { text: string | null }) {
  const bullets = (text ?? "").split(/\r?\n/).filter((l) => l.trim());
  if (bullets.length === 0) return null;
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {bullets.map((bullet, index) => (
        <li key={index}>
          <Line line={bullet} />
        </li>
      ))}
    </ul>
  );
}

/** Who it's for and Care: headed points, each line's lead in bold. */
export function PointsText({ text }: { text: string | null }) {
  const points = splitPoints(text);
  if (points.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {points.map((point, index) => (
        <div key={index} className="flex flex-col gap-1">
          {point.heading ? (
            <p className="font-semibold">{point.heading}</p>
          ) : null}
          {point.body.split("\n").map((line, i) =>
            line.trim() ? (
              <p key={i}>
                {hasBulletMarker(line) ? "• " : null}
                <Line line={line} />
              </p>
            ) : null,
          )}
        </div>
      ))}
    </div>
  );
}
