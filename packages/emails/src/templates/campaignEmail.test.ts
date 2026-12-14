import { describe, expect, it } from "vitest";
import {
  campaignImageSources,
  cleanCampaignHtml,
  fillMergeFields,
  imageFileKey,
  mergeFieldsIn,
  renderCampaignEmail,
  rewriteCampaignImages,
} from "./campaignEmail";

const DESIGN = `<!DOCTYPE html><html><head><title>Hi</title><style>@media (max-width:600px){.w{width:100%!important}}</style><script>alert(1)</script></head><body style="margin:0"><table class="w" width="600"><tr><td style="background:url('bg.jpg')"><img src="images/Hero.PNG" alt="Mat" onerror="x()"><a href="javascript:alert(1)">bad</a><a href="https://www.onwei.in">Hi {{first_name}}</a><form><input></form><iframe src="https://x.test"></iframe></td></tr></table></body></html>`;

describe("cleanCampaignHtml", () => {
  it("keeps the design and removes unsafe parts", () => {
    const { html, removed } = cleanCampaignHtml(DESIGN);
    expect(html).toContain("<style>@media");
    expect(html).toContain('<table class="w" width="600">');
    expect(html).toContain("background:url('bg.jpg')");
    expect(html).toContain("{{first_name}}");
    expect(html).not.toMatch(/script|onerror|javascript:|<form|<iframe/i);
    expect(removed).toEqual(
      expect.arrayContaining([
        "scripts",
        "forms",
        "embedded pages or videos",
        "click and load actions (on... attributes)",
      ]),
    );
  });
});

describe("merge fields", () => {
  it("finds each field once", () => {
    expect(mergeFieldsIn("{{first_name}} {{ first_name }} {{x}}")).toEqual([
      "first_name",
      "x",
    ]);
  });

  it("fills known fields, escaped, and leaves others", () => {
    expect(
      fillMergeFields("Hi {{first_name}} {{other}}", { first_name: "<A&B>" }),
    ).toBe("Hi &lt;A&amp;B&gt; {{other}}");
  });
});

describe("images", () => {
  it("matches uploaded files by name, any folder or case", () => {
    expect(imageFileKey("images/Hero%20Photo.PNG?v=2")).toBe("hero photo.png");
    const html = rewriteCampaignImages(
      `<img src="images/Hero.PNG"><td background="bg.jpg" style="background:url('bg.jpg')"><img src="https://cdn.test/hero.png">`,
      {
        "hero.png": "https://blob.test/hero.png",
        "BG.jpg": "https://blob.test/bg.jpg",
      },
    );
    expect(html).toBe(
      `<img src="https://blob.test/hero.png"><td background="https://blob.test/bg.jpg" style="background:url('https://blob.test/bg.jpg')"><img src="https://cdn.test/hero.png">`,
    );
  });

  it("lists every image address", () => {
    expect(
      campaignImageSources(
        `<img src="a.png"><td background="b.jpg" style="background-image:url(c.gif)">`,
      ).sort(),
    ).toEqual(["a.png", "b.jpg", "c.gif"]);
  });
});

describe("renderCampaignEmail", () => {
  const base = {
    subject: "Hello {{first_name}}",
    preheader: "New mats",
    values: { first_name: "Priya" },
    unsubscribeUrl: "https://www.onwei.in/email/unsubscribe?t=a&b",
    oneClickUnsubscribeUrl: "https://www.onwei.in/api/email/unsubscribe?t=a",
  };

  it("adds a footer and one-click headers to offers without their own link", () => {
    const email = renderCampaignEmail({
      ...base,
      html: "<p>Hi {{first_name}}</p>",
      marketing: true,
    });
    expect(email.subject).toBe("Hello Priya");
    expect(email.html).toMatch(/^<!DOCTYPE html>/);
    expect(email.html).toContain("<p>Hi Priya</p>");
    expect(email.html).toContain("New mats");
    expect(email.html).toContain(
      'href="https://www.onwei.in/email/unsubscribe?t=a&amp;b"',
    );
    expect(email.headers?.["List-Unsubscribe"]).toBe(
      "<https://www.onwei.in/api/email/unsubscribe?t=a>",
    );
    expect(email.text).toContain("Hi Priya");
    expect(email.text).not.toContain("New mats");
  });

  it("uses their own unsubscribe link and adds no second footer", () => {
    const email = renderCampaignEmail({
      ...base,
      html: '<html><body><p>Hi</p><a href="{{unsubscribe_url}}">Stop</a></body></html>',
      marketing: true,
    });
    expect(email.html).not.toContain("signed up for Onwei news");
    expect(email.html).toContain(
      '<a href="https://www.onwei.in/email/unsubscribe?t=a&amp;b">Stop</a>',
    );
  });

  it("sends service emails without footer or headers", () => {
    const email = renderCampaignEmail({
      ...base,
      html: "<p>Your pre-order ships Friday</p>",
      marketing: false,
    });
    expect(email.headers).toBeUndefined();
    expect(email.html).not.toContain("Unsubscribe");
  });
});
