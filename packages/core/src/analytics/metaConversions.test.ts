import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  buildLeadPayload,
  hashEmail,
  hashPhone,
  fbcFromClickId,
  metaMatchForPixel,
  metaRequestContext,
  sendMetaLead,
  splitName,
  userDataOf,
} from "./metaConversions";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const env = {
  NEXT_PUBLIC_META_PIXEL_ID: "123",
  META_CAPI_ACCESS_TOKEN: "tok",
} as NodeJS.ProcessEnv;

describe("hashing", () => {
  it("trims and lowercases the email", () => {
    expect(hashEmail("  A@Example.COM ")).toBe(sha("a@example.com"));
    expect(hashEmail("")).toBeNull();
  });

  it("keeps digits with the country code", () => {
    expect(hashPhone("+91 98765 43210")).toBe(sha("919876543210"));
    expect(hashPhone("9876543210")).toBe(sha("919876543210"));
    expect(hashPhone(null)).toBeNull();
  });
});

describe("buildLeadPayload", () => {
  it("builds one Lead event", () => {
    const payload = buildLeadPayload({
      eventId: "e1",
      email: "a@b.co",
      phone: "+919876543210",
      ip: "1.2.3.4",
      userAgent: "UA",
      fbp: "fb.1.1.1",
      sourceUrl: "https://www.onwei.in/ontheway",
      contentName: "waitlist",
      now: new Date(1_700_000_000_000),
    });
    expect(payload).toEqual({
      data: [
        {
          event_name: "Lead",
          event_time: 1_700_000_000,
          event_id: "e1",
          action_source: "website",
          event_source_url: "https://www.onwei.in/ontheway",
          custom_data: { content_name: "waitlist" },
          user_data: {
            em: [sha("a@b.co")],
            ph: [sha("919876543210")],
            client_ip_address: "1.2.3.4",
            client_user_agent: "UA",
            fbp: "fb.1.1.1",
          },
        },
      ],
    });
  });

  it("adds the test code only when given", () => {
    expect(buildLeadPayload({ eventId: "e" }, "TEST1").test_event_code).toBe(
      "TEST1",
    );
    expect(buildLeadPayload({ eventId: "e" })).not.toHaveProperty(
      "test_event_code",
    );
  });
});

describe("sendMetaLead", () => {
  it("does nothing without the pixel id or token", async () => {
    const fetchMock = vi.fn();
    expect(
      await sendMetaLead(
        { eventId: "e" },
        { fetch: fetchMock, env: {}, store: null },
      ),
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to the pixel's events endpoint", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(
      await sendMetaLead(
        { eventId: "e" },
        { fetch: fetchMock, env, store: null },
      ),
    ).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain("/123/events?access_token=tok");
    expect(JSON.parse(init.body as string).data[0].event_id).toBe("e");
  });

  it("never throws when Meta fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async () => {
      throw new Error("down");
    });
    expect(
      await sendMetaLead(
        { eventId: "e" },
        { fetch: fetchMock, env, store: null },
      ),
    ).toBe(false);
    errorSpy.mockRestore();
  });
});

describe("metaRequestContext", () => {
  it("reads Meta's cookies and the page", () => {
    const request = new Request("https://x/api", {
      headers: {
        cookie: "a=1; _fbp=fb.1.2.3; _fbc=fb.1.2.abc",
        "user-agent": "UA",
        referer: "https://www.onwei.in/ontheway",
      },
    });
    expect(metaRequestContext(request)).toEqual({
      userAgent: "UA",
      fbp: "fb.1.2.3",
      fbc: "fb.1.2.abc",
      sourceUrl: "https://www.onwei.in/ontheway",
    });
  });
});

describe("userDataOf (advanced matching)", () => {
  it("cleans every field the way Meta asks before hashing", () => {
    const data = userDataOf({
      email: " Asha@Example.COM ",
      phone: "98765 43210",
      firstName: "Asha",
      lastName: "D'Souza",
      city: "New Delhi",
      state: "Tamil Nadu",
      zip: " 560 001 ",
      country: "India",
      externalId: "cust_1",
    });
    expect(data).toEqual({
      em: [sha("asha@example.com")],
      ph: [sha("919876543210")],
      fn: [sha("asha")],
      ln: [sha("dsouza")],
      ct: [sha("newdelhi")],
      st: [sha("tamilnadu")],
      zp: [sha("560001")],
      country: [sha("in")],
      external_id: [sha("cust_1")],
    });
  });
  it("leaves out what we don't know", () => {
    expect(userDataOf({ country: "Narnia" })).toEqual({});
  });
});

describe("splitName", () => {
  it("takes the first and last word", () => {
    expect(splitName(" Asha Rao Kumar ")).toEqual({
      firstName: "Asha",
      lastName: "Kumar",
    });
    expect(splitName("Asha")).toEqual({ firstName: "Asha", lastName: null });
    expect(splitName(null)).toEqual({ firstName: null, lastName: null });
  });
});

describe("metaMatchForPixel", () => {
  it("gives the pixel plain hashed strings, never browser details", () => {
    const match = metaMatchForPixel({
      email: "a@b.co",
      ip: "1.2.3.4",
      fbp: "fb.1.2.3",
    });
    expect(match).toEqual({ em: sha("a@b.co") });
  });
});

describe("fbcFromClickId", () => {
  it("builds Meta's click cookie value", () => {
    expect(fbcFromClickId("AbC_1-2", new Date(1700000000000))).toBe(
      "fb.1.1700000000000.AbC_1-2",
    );
  });
  it("refuses odd values", () => {
    expect(fbcFromClickId("a;b")).toBeNull();
    expect(fbcFromClickId("")).toBeNull();
  });
});

describe("metaRequestContext without a click cookie", () => {
  it("falls back to the ad's click id on the page address", () => {
    const request = new Request("https://x/api", {
      headers: { referer: "https://www.onwei.in/?fbclid=IwAR123" },
    });
    expect(metaRequestContext(request).fbc).toMatch(/^fb\.1\.\d+\.IwAR123$/);
  });
});
