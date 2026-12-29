import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { CUSTOMER_CHECK_EXAMPLES } from "../src/data/customerCheckPage.js";

const calls: Array<{ query: string; values: unknown[] }> = [];
vi.mock("./db.js", () => ({
  getSqlClient: () => async (query: string, values: unknown[] = []) => {
    calls.push({ query, values });
    if (query.includes("FROM developer_api_keys")) {
      return [{ api_key_id: 7, client_id: 11, key_status: "active", client_status: "active", licence_type: "commercial", minute_limit: 60, daily_limit: 500, expires_at: "2099-01-01T00:00:00.000Z", last_used_at: "2026-12-01T00:00:00.000Z" }];
    }
    return query.includes("WITH increments") ? [{ minute_count: 1, day_count: 1 }] : [];
  },
}));
const { default: handler } = await import("../api/customer-check.js");

const KEY = `ra_live_${"a".repeat(43)}`;
const LINKS = { links: [{ type: "incorporation", country: "GB" }, { type: "source_of_funds", country: "RU" }] };

async function send(options: { method?: string; body?: unknown; key?: string | null; query?: Record<string, string>; type?: string } = {}) {
  const state = { code: 200, body: undefined as any, headers: new Map<string, string>() };
  const key = options.key === undefined ? KEY : options.key;
  const req = { method: options.method ?? "POST", query: options.query ?? {}, body: "body" in options ? options.body : LINKS, headers: { "content-type": options.type ?? "application/json", ...(key ? { "x-regactions-key": key } : {}) }, socket: {} } as unknown as VercelRequest;
  const res = {
    setHeader(name: string, value: string) { state.headers.set(name, value); return this; },
    status(code: number) { state.code = code; return this; },
    json(body: unknown) { state.body = body; return this; },
    send(body: unknown) { state.body = body; return this; },
  } as unknown as VercelResponse;
  await handler(req, res);
  return state;
}

describe("customer check API", () => {
  beforeEach(() => { calls.length = 0; });

  it("answers a licensed request and counts it once, without storing the countries", async () => {
    const response = await send();
    expect(response.code).toBe(200);
    expect(response.body).toMatchObject({ level: "very-high", humanReview: "required", attribution: { licence: "Commercial licence" } });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const usage = calls.filter(({ query }) => query.includes("INSERT INTO developer_api_usage_events"));
    expect(usage).toHaveLength(1);
    expect(usage[0].values).toContain("/api/customer-check");
    expect(JSON.stringify(calls)).not.toMatch(/source_of_funds|"RU"/);
  });

  it("needs a key", async () => {
    const response = await send({ key: null });
    expect(response.code).toBe(401);
    expect(response.body.error).toBe("registration_required");
  });

  it("refuses a bad request before it uses any allowance", async () => {
    for (const body of [undefined, "{nope", { links: [] }, { ...LINKS, name: "Jane Doe" }]) {
      const response = await send({ body });
      expect(response.code).toBe(400);
      expect(response.body.error).toMatch(/\.$/);
    }
    expect((await send({ type: "application/x-www-form-urlencoded" })).body.error).toMatch(/Content-Type: application\/json/);
    expect((await send({ query: { format: "xml" } })).code).toBe(400);
    expect((await send({ method: "GET" })).code).toBe(405);
    expect(calls).toEqual([]);
  });

  it("explains broken JSON the way the live server reports it, by throwing when the body is read", async () => {
    const state = { code: 0, body: undefined as any };
    const req = { method: "POST", query: {}, headers: { "content-type": "application/json" }, get body() { throw new Error("Invalid JSON"); } } as unknown as VercelRequest;
    const res = { setHeader() { return this; }, status(code: number) { state.code = code; return this; }, json(body: unknown) { state.body = body; return this; } } as unknown as VercelResponse;
    await handler(req, res);
    expect(state).toEqual({ code: 400, body: { error: "The request is not valid JSON." } });
  });

  it("returns a PDF record", async () => {
    const response = await send({ query: { format: "pdf" } });
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toMatch(/regactions-customer-check-\d{4}-\d{2}-\d{2}\.pdf/);
    expect(response.body.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("accepts the request shown in the guide", async () => {
    const body = CUSTOMER_CHECK_EXAMPLES[0].code.match(/-d '(.+)'/)![1];
    // Any level: ratings change, and this checks that the printed request works.
    expect((await send({ body })).body.level).toMatch(/^(?:low|moderate|high|very-high)$/);
  });
});
