import { getSiteSetting } from "@onwei/core";

// Company details required by law for an online shop in India (Companies Act
// s.12(3)(c) with Rule 26; Consumer Protection (E-Commerce) Rules 2020) are
// shown on Contact Us (the footer's Contact Us link), not in a footer strip
// (owner, 2026-12-11: the footer already carries the copyright line).

/** Legal company details (name, CIN, registered office) for Contact Us. */
export async function CompanyInfo({
  outerClassName,
}: {
  /** Wraps the block in a div with these classes (only when it shows). */
  outerClassName?: string;
}) {
  const s = await getSiteSetting();
  if (!s.companyName && !s.companyCin && !s.registeredAddress) return null;
  const block = (
    <section
      id="company"
      className="flex scroll-mt-24 flex-col gap-2 font-grotesk text-[length:max(0.875rem,12px)] leading-[1.6] text-onwei-blue"
    >
      <h2 className="font-display text-[length:max(1.125rem,15px)] font-bold uppercase leading-none">
        Company details
      </h2>
      {s.companyName ? <p>{s.companyName}</p> : null}
      {s.companyCin ? <p>CIN: {s.companyCin}</p> : null}
      {s.registeredAddress ? (
        <p>
          Registered office: {s.registeredAddress.replace(/\s*\n\s*/g, ", ")}
        </p>
      ) : null}
    </section>
  );
  return outerClassName ? <div className={outerClassName}>{block}</div> : block;
}

/** The Grievance Officer block for Contact Us and the legal pages. */
export async function GrievanceOfficer({
  tone = "light",
  outerClassName,
}: {
  tone?: "light" | "dark";
  /** Wraps the block in a div with these classes (only when it shows). */
  outerClassName?: string;
}) {
  const s = await getSiteSetting();
  if (!s.grievanceOfficerName && !s.grievanceOfficerEmail) return null;
  const text = tone === "dark" ? "text-onwei-beige" : "text-onwei-blue";
  const block = (
    <section
      id="grievance"
      className={`flex scroll-mt-24 flex-col gap-2 font-grotesk text-[length:max(0.875rem,12px)] leading-[1.6] ${text}`}
    >
      <h2 className="font-display text-[length:max(1.125rem,15px)] font-bold uppercase leading-none">
        Grievance Officer
      </h2>
      <p>
        {[s.grievanceOfficerName, s.grievanceOfficerTitle]
          .filter(Boolean)
          .join(", ")}
        {s.companyName ? ` (${s.companyName})` : ""}
      </p>
      {s.grievanceOfficerEmail ? (
        <p>
          Email:{" "}
          <a className="underline" href={`mailto:${s.grievanceOfficerEmail}`}>
            {s.grievanceOfficerEmail}
          </a>
        </p>
      ) : null}
      {s.grievanceOfficerPhone ? (
        <p>
          Phone:{" "}
          <a
            className="underline"
            href={`tel:${s.grievanceOfficerPhone.replace(/\s+/g, "")}`}
          >
            {s.grievanceOfficerPhone}
          </a>
        </p>
      ) : null}
      <p className="opacity-80">
        We acknowledge every complaint within 48 hours and resolve it within one
        month of receiving it.
      </p>
    </section>
  );
  return outerClassName ? <div className={outerClassName}>{block}</div> : block;
}
