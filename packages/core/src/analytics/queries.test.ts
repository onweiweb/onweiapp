import { beforeEach, describe, expect, it, vi } from "vitest";

const groupBy = vi.fn();
vi.mock("@onwei/database", () => ({
  prisma: { waitlistEntry: { groupBy: (...a: unknown[]) => groupBy(...a) } },
}));

import { AnalyticsUnavailableError, runHogql } from "./posthogClient";
import {
  getBlogReport,
  getCookieChoices,
  getEngagement,
  getPageReady,
  getFormFunnels,
  getLocations,
  getShopFunnel,
  getSourceBreakdown,
  getTrafficSummary,
} from "./queries";

const config = {
  host: "https://us.posthog.com",
  projectId: "1",
  personalApiKey: "k",
  environment: "production",
};

function mockFetch(...results: unknown[][][]) {
  const fn = vi.fn();
  for (const r of results) {
    fn.mockResolvedValueOnce({ ok: true, json: async () => ({ results: r }) });
  }
  return fn as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

beforeEach(() => {
  groupBy.mockReset();
});

describe("posthog queries", () => {
  it("throws NOT_CONFIGURED without keys", async () => {
    await expect(
      getTrafficSummary({ days: 7, config: null }),
    ).rejects.toMatchObject({ reason: "NOT_CONFIGURED" });
  });

  it("throws REQUEST_FAILED on a bad response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false });
    await expect(
      getTrafficSummary({ days: 7, config, fetchImpl: fetchImpl as never }),
    ).rejects.toBeInstanceOf(AnalyticsUnavailableError);
  });

  it("sends the key, environment and page filter as values, not in the SQL", async () => {
    const fetchImpl = mockFetch([[10, 4]], [["2026-10-01", 10, 4]]);
    const out = await getTrafficSummary({
      days: 30,
      page: { kind: "pageType", value: "waitlist" },
      config,
      fetchImpl,
    });
    expect(out.totalViews).toBe(10);
    expect(out.uniqueVisitors).toBe(4);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://us.posthog.com/api/projects/1/query/");
    expect(init.headers.Authorization).toBe("Bearer k");
    const body = JSON.parse(init.body);
    expect(body.query.values).toMatchObject({
      env: "production",
      page_type: "waitlist",
    });
    expect(body.query.query).not.toContain("waitlist");
  });

  it("gives up when PostHog does not answer in time", async () => {
    const fetchImpl = vi.fn(
      (_url: unknown, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(init.signal.reason),
          );
        }),
    );
    await expect(
      runHogql(
        "SELECT 1",
        {},
        {
          config,
          fetchImpl: fetchImpl as never,
          timeoutMs: 10,
        },
      ),
    ).rejects.toMatchObject({ reason: "REQUEST_FAILED" });
  });

  it("buckets days in India time", async () => {
    const fetchImpl = mockFetch([[1, 1]], []);
    await getTrafficSummary({ days: 7, config, fetchImpl });
    const queries = (fetchImpl.mock.calls as [string, { body: string }][]).map(
      (c) => JSON.parse(c[1].body).query.query as string,
    );
    expect(queries.some((q) => q.includes("Asia/Kolkata"))).toBe(true);
  });

  it("treats mixed-case UTM values like the stored slugs", async () => {
    groupBy.mockResolvedValue([
      {
        utmSource: "instagram",
        utmMedium: "bio",
        utmCampaign: "launch-week",
        referrerHost: null,
        _count: { _all: 1 },
      },
    ]);
    const fetchImpl = mockFetch([["Instagram", "Bio", "Launch Week", "", 4]]);
    const rows = await getSourceBreakdown({ days: 7, config, fetchImpl });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      label: "Instagram bio link",
      campaign: "launch-week",
      visits: 4,
      signups: 1,
    });
  });

  it("leaves signups out of sources and locations when a page filter is on", async () => {
    const page = { kind: "pageType", value: "home" } as const;
    const sources = await getSourceBreakdown({
      days: 7,
      page,
      config,
      fetchImpl: mockFetch([["instagram", "bio", "launch", "", 10]]),
    });
    expect(sources[0]).toMatchObject({ signups: null, signupRate: null });
    const locations = await getLocations({
      days: 7,
      page,
      config,
      fetchImpl: mockFetch([["Hyderabad", "India", 3]]),
    });
    expect(locations.signupsHidden).toBe(true);
    expect(locations.signups).toEqual([]);
    expect(groupBy).not.toHaveBeenCalled();
  });

  it("merges visits and signups by friendly source and campaign and computes the rate", async () => {
    groupBy.mockResolvedValue([
      {
        utmSource: "instagram",
        utmMedium: "bio",
        utmCampaign: "launch",
        referrerHost: null,
        _count: { _all: 2 },
      },
    ]);
    const fetchImpl = mockFetch([
      ["instagram", "bio", "launch", "", 10],
      ["instagram", "bio", "teaser", "", 4],
      [null, null, null, "l.instagram.com", 5],
      [null, null, null, "", 20],
    ]);
    const rows = await getSourceBreakdown({ days: 7, config, fetchImpl });
    const launch = rows.find((r) => r.campaign === "launch");
    expect(launch).toMatchObject({
      label: "Instagram bio link",
      visits: 10,
      signups: 2,
    });
    expect(launch!.signupRate).toBeCloseTo(0.2);
    expect(rows.find((r) => r.campaign === "teaser")).toMatchObject({
      label: "Instagram bio link",
      visits: 4,
      signups: 0,
    });
    expect(rows.find((r) => r.label === "Instagram")).toMatchObject({
      campaign: null,
      visits: 5,
    });
    expect(rows[0]!.label).toBe("Direct or unknown");
  });

  it("maps engagement numbers", async () => {
    const fetchImpl = mockFetch([[200, 80, 95.4, 2.34, 62, 3400]]);
    expect(await getEngagement({ days: 7, config, fetchImpl })).toEqual({
      visits: 200,
      bounceRate: 0.4,
      averageSeconds: 95,
      pagesPerVisit: 2.3,
      typicalScrollPercent: 62,
      typicalSecondsToFirstInteraction: 3.4,
    });
  });

  it("counts cookie bar choices per visit", async () => {
    const fetchImpl = mockFetch([
      ["accepted", 40],
      ["declined", 7],
    ]);
    expect(await getCookieChoices({ days: 7, config, fetchImpl })).toEqual({
      accepted: 40,
      declined: 7,
    });
    const [, init] = fetchImpl.mock.calls[0] as [string, { body: string }];
    const body = JSON.parse(init.body);
    expect(body.query.query).toContain("event = 'cookie_choice'");
  });

  it("reads typical phone page-ready times, zero with no loads", async () => {
    expect(
      await getPageReady({
        days: 7,
        config,
        fetchImpl: mockFetch([[2400.4, 6100, 3900, 120]]),
      }),
    ).toEqual({
      phoneMedianMs: 2400,
      phoneSlowMs: 6100,
      inAppMedianMs: 3900,
      phoneLoads: 120,
    });
    expect(
      await getPageReady({
        days: 7,
        config,
        fetchImpl: mockFetch([[0, 0, 0, 0]]),
      }),
    ).toMatchObject({ phoneMedianMs: 0, phoneLoads: 0 });
  });

  it("builds a form funnel and where people left", async () => {
    const fetchImpl = mockFetch([
      ["waitlist", "form_started", null, 0, 100],
      ["waitlist", "field_completed", "email", 1, 60],
      ["waitlist", "field_completed", "name", 0, 80],
      ["waitlist", "submit_attempt", null, 0, 40],
      ["waitlist", "submit_success", null, 0, 30],
      ["waitlist", "form_abandoned", "email", 0, 25],
      ["waitlist", "form_abandoned", "phone", 0, 10],
    ]);
    const [form] = await getFormFunnels({ days: 7, config, fetchImpl });
    expect(form!.steps.map((s) => s.label)).toEqual([
      "Started the form",
      "Filled in name",
      "Filled in email",
      "Pressed the button",
      "Joined",
    ]);
    expect(form!.leftAt[0]).toEqual({ field: "email", people: 25 });
  });

  it("names fields and the last step in plain words", async () => {
    const fetchImpl = mockFetch([
      ["warranty", "form_started", null, 0, 4],
      ["warranty", "field_completed", "orderNumber", 0, 3],
      ["warranty", "submit_success", null, 0, 2],
      ["warranty", "form_abandoned", "fullName", 0, 1],
    ]);
    const [form] = await getFormFunnels({ days: 7, config, fetchImpl });
    expect(form!.steps.map((s) => s.label)).toEqual([
      "Started the form",
      "Filled in order number",
      "Pressed the button",
      "Claim sent",
    ]);
    expect(form!.leftAt[0]).toEqual({ field: "name", people: 1 });
  });

  it("builds the blog report from post views and card clicks", async () => {
    const fetchImpl = mockFetch(
      [["/journal/a-post", 20, 12, 3, 6]],
      [
        ["home", 5],
        ["waitlist", 2],
      ],
    );
    const out = await getBlogReport({ days: 30, config, fetchImpl });
    expect(out.posts).toEqual([
      { path: "/journal/a-post", views: 20, visitors: 12, readMost: 0.5 },
    ]);
    expect(out.clicksBySource).toEqual([
      { source: "home", clicks: 5 },
      { source: "waitlist", clicks: 2 },
    ]);
  });

  it("ignores a page filter for the blog report", async () => {
    const fetchImpl = mockFetch([], []);
    await getBlogReport({
      days: 7,
      page: { kind: "pageType", value: "home" },
      config,
      fetchImpl,
    });
    const body = JSON.parse(fetchImpl.mock.calls[0]![1].body as string);
    expect(JSON.stringify(body)).not.toContain("page_type");
  });
});

describe("getShopFunnel", () => {
  it("counts each visit once per step, merging the bag events", async () => {
    const rows = [
      ["$pageview", "Mobile", ["a", "b", "c"]],
      ["product_viewed", "Mobile", ["a", "b"]],
      ["add_to_cart", "Mobile", ["a"]],
      ["preorder_clicked", "Mobile", ["a", "b"]],
      ["purchase_completed", "Mobile", ["a"]],
    ];
    const groups = await getShopFunnel({
      days: 7,
      split: "device",
      config,
      fetchImpl: mockFetch(rows),
    });
    expect(groups).toHaveLength(1);
    const steps = Object.fromEntries(
      groups[0]!.steps.map((step) => [step.label, step.visits]),
    );
    expect(steps).toMatchObject({
      Visited: 3,
      "Viewed a product": 2,
      "Added to bag": 2,
      "Started checkout": 0,
      Paid: 1,
    });
  });

  it("counts a repeated order once, in the visit that first paid it", async () => {
    const rows = [
      ["$pageview", "Mobile", ["a", "b"], []],
      ["$pageview", "Desktop", ["c", "old"], []],
      // b paid its own order too, so it stays although it repeated ONW1.
      [
        "purchase_completed",
        "Mobile",
        ["a", "b"],
        [
          ["ONW1", "b", 200],
          ["ONW1", "a", 100],
          ["ONW2", "b", 300],
        ],
      ],
      // c only reopened ONW1; "old" was sent before order numbers existed.
      ["purchase_completed", "Desktop", ["c", "old"], [["ONW1", "c", 400]]],
    ];
    const groups = await getShopFunnel({
      days: 7,
      split: "device",
      config,
      fetchImpl: mockFetch(rows),
    });
    const paid = Object.fromEntries(
      groups.map((g) => [
        g.group,
        g.steps.find((step) => step.label === "Paid")!.visits,
      ]),
    );
    expect(paid).toEqual({ Mobile: 2, Desktop: 1 });
  });
});
