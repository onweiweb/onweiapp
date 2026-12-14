import { describe, expect, it } from "vitest";
import { prepareCampaignHtml } from "./campaignHtml";
import { emailSelectionLabel } from "./campaignShared";
import {
  emailAllowed,
  emailContactMatches,
  type EmailContact,
} from "./contacts";
import { emailValuesFor } from "./campaign";

const JAN = new Date("2026-01-10T06:00:00Z");

function contact(parts: Partial<EmailContact> = {}): EmailContact {
  return {
    key: "a@example.test",
    name: "Priya Sharma",
    suppressed: false,
    insider: null,
    customer: null,
    subscriber: null,
    ...parts,
  };
}
const insider = (o: { unsubscribed?: boolean; code?: string | null } = {}) => ({
  id: "w1",
  code: o.code === undefined ? "WEI4821" : o.code,
  joinedAt: JAN,
  unsubscribed: o.unsubscribed ?? false,
});
const customer = (orders = 0) => ({
  id: "c1",
  joinedAt: JAN,
  orders,
  preorders: 0,
});
const subscriber = (
  o: { consented?: boolean; unsubscribed?: boolean } = {},
) => ({
  id: "s1",
  joinedAt: JAN,
  consented: o.consented ?? true,
  unsubscribed: o.unsubscribed ?? false,
});

describe("who may get an email", () => {
  it("offers: Insiders and consented subscribers, never anyone unsubscribed", () => {
    expect(emailAllowed(contact({ insider: insider() }), "MARKETING")).toBe(
      true,
    );
    expect(
      emailAllowed(contact({ subscriber: subscriber() }), "MARKETING"),
    ).toBe(true);
    expect(
      emailAllowed(
        contact({ subscriber: subscriber({ consented: false }) }),
        "MARKETING",
      ),
    ).toBe(false);
    expect(emailAllowed(contact({ customer: customer(3) }), "MARKETING")).toBe(
      false,
    );
    expect(
      emailAllowed(
        contact({ insider: insider(), suppressed: true }),
        "MARKETING",
      ),
    ).toBe(false);
    // Unsubscribed from the newsletter blocks offers even for an Insider.
    expect(
      emailAllowed(
        contact({
          insider: insider(),
          subscriber: subscriber({ unsubscribed: true }),
        }),
        "MARKETING",
      ),
    ).toBe(false);
  });

  it("service: Insiders and buyers, even if they unsubscribed from offers", () => {
    expect(
      emailAllowed(
        contact({ customer: customer(1), suppressed: true }),
        "SERVICE",
      ),
    ).toBe(true);
    expect(emailAllowed(contact({ customer: customer(0) }), "SERVICE")).toBe(
      false,
    );
    expect(
      emailAllowed(
        contact({ insider: insider({ unsubscribed: true }) }),
        "SERVICE",
      ),
    ).toBe(true);
    expect(emailAllowed(contact({ subscriber: subscriber() }), "SERVICE")).toBe(
      false,
    );
  });
});

describe("emailContactMatches", () => {
  const both = contact({ insider: insider(), customer: customer(2) });
  it("filters by group, date and search", () => {
    expect(emailContactMatches(both, { group: "insiders" })).toBe(true);
    expect(emailContactMatches(both, { group: "customers" })).toBe(false);
    expect(emailContactMatches(both, { group: "bought" })).toBe(true);
    expect(emailContactMatches(both, { group: "subscribers" })).toBe(false);
    expect(
      emailContactMatches(both, { group: "all", from: "2026-01-11" }),
    ).toBe(false);
    expect(emailContactMatches(both, { group: "all", to: "2026-01-10" })).toBe(
      true,
    );
    expect(emailContactMatches(both, { group: "all", q: "wei4821" })).toBe(
      true,
    );
    expect(emailContactMatches(both, { group: "all", q: "example.test" })).toBe(
      true,
    );
    expect(emailContactMatches(both, { group: "all", q: "rahul" })).toBe(false);
  });
});

describe("emailValuesFor", () => {
  it("fills names with a fallback and needs a code only when used", () => {
    expect(emailValuesFor(contact({ name: "" }), ["first_name"])).toEqual({
      first_name: "there",
      full_name: "there",
    });
    expect(
      emailValuesFor(contact({ insider: insider({ code: null }) }), [
        "insider_code",
      ]),
    ).toBeNull();
    expect(
      emailValuesFor(contact({ insider: insider() }), ["insider_code"])
        ?.insider_code,
    ).toBe("WEI4821");
  });
});

describe("prepareCampaignHtml", () => {
  it("connects uploaded images and passes a clean email", () => {
    const { html, check } = prepareCampaignHtml({
      html: '<p>Hi {{first_name}}</p><img src="hero.jpg" alt="Mat"><a href="https://www.onwei.in">Shop</a>',
      images: { "hero.jpg": "https://blob.test/hero.jpg" },
      kind: "SERVICE",
    });
    expect(html).toContain('src="https://blob.test/hero.jpg"');
    expect(check.problems).toEqual([]);
    expect(check.warnings).toEqual([]);
  });

  it("blocks missing images and unknown blanks", () => {
    const { check } = prepareCampaignHtml({
      html: '<p>Hi {{name}}</p><img src="hero.jpg">',
      images: {},
      kind: "MARKETING",
      subject: "For {{FNAME}}",
    });
    expect(check.problems).toHaveLength(2);
    expect(check.problems[0]).toContain("{{name}}, {{FNAME}}");
    expect(check.problems[1]).toContain("hero.jpg");
    expect(check.warnings.join(" ")).toContain("no description");
    expect(check.notes.join(" ")).toContain("unsubscribe line");
  });

  it("warns about size, http links and empty links", () => {
    const { check } = prepareCampaignHtml({
      html: `<p>${"x".repeat(110_000)}</p><a href="http://a.test">a</a><a href="#">b</a>`,
      images: {},
      kind: "SERVICE",
    });
    const all = check.warnings.join(" ");
    expect(all).toContain("100KB");
    expect(all).toContain("http://");
    expect(all).toContain("go nowhere");
  });

  it("calls an empty file empty", () => {
    expect(
      prepareCampaignHtml({
        html: "<script>x</script>",
        images: {},
        kind: "SERVICE",
      }).check.problems[0],
    ).toContain("empty");
  });
});

describe("emailSelectionLabel", () => {
  it("describes a filter", () => {
    expect(
      emailSelectionLabel({
        mode: "filter",
        filter: { group: "insiders", from: "2026-12-01" },
        except: ["a@x.test"],
      }),
    ).toBe("Insiders, joined from 2026-12-01, minus 1 unticked");
  });
});
