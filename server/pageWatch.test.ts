import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql, send, enqueue } = vi.hoisted(() => ({
  sql: vi.fn(async (..._args: unknown[]): Promise<unknown[]> => []),
  send: vi.fn(async (_command: { input: any }) => ({ MessageId: "m-1" })),
  enqueue: vi.fn(async (..._args: unknown[]) => ({ id: 7 })),
}));
vi.mock("./db.js", () => ({ getSqlClient: () => sql }));
vi.mock("./services/productFunnel.js", () => ({ recordProductFunnelEvent: vi.fn(async () => ({ recorded: true })) }));
vi.mock("./services/emailDigest.js", async (original) => ({ ...(await original<object>()), enqueueDigestItem: enqueue }));
vi.mock("@aws-sdk/client-ses", () => ({
  SESClient: class { send = send; },
  SendEmailCommand: class { constructor(public input: unknown) {} },
}));

import subscribe from "../api/monitors/subscribe.js";
import verify from "../api/monitors/verify/[token].js";
import { recordProductFunnelEvent } from "./services/productFunnel.js";
import processMonitors from "../api/cron/process-monitors.js";
import { getCountryByIso2 } from "../src/data/countries.js";
import { countrySnapshot } from "../src/data/countryWatchSnapshot.js";

function response() {
  const res: any = { statusCode: 0, body: null, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return this; } };
  return res;
}
/** The statement text, whether called as a tagged template or a function. */
const text = (call: unknown[]) => Array.isArray(call[0]) ? (call[0] as string[]).join("?") : String(call[0]);

beforeEach(() => {
  process.env.AWS_ACCESS_KEY_ID = "x"; process.env.AWS_SECRET_ACCESS_KEY = "x"; process.env.CRON_SECRET = "s";
  sql.mockReset(); send.mockClear(); enqueue.mockClear();
});

describe("email me when this changes", () => {
  const request = async (body: object) => {
    sql.mockImplementation(async (...call: unknown[]) => text(call).includes("RETURNING id::text") ? [{ id: "1" }] : [{ count: 0 }]);
    const res = response();
    await subscribe({ method: "POST", body } as any, res);
    return res;
  };

  it("stores one address per page and sends a confirmation that states the promise", async () => {
    const res = await request({ kind: "page_watch", email: "A@Example.com", label: "Spam text", scope: { path: "/countries/lebanon/?x=1", extra: "no" } });
    expect(res.statusCode).toBe(200);
    const insert = sql.mock.calls.find((call) => text(call).includes("INSERT INTO public.monitor_profiles"))!;
    expect(insert).toContain("a@example.com");
    expect(insert).toContain("Lebanon");
    expect(insert).toContain('{"path":"/countries/lebanon"}');
    expect(insert).not.toContain("Spam text");
    for (const column of ["label", "scope", "frequency", "status"]) {
      expect(text(insert)).toContain(`${column} = CASE WHEN monitor_profiles.status IN ('active', 'paused') THEN monitor_profiles.${column}`);
    }
    expect(text(insert)).not.toContain("management_token = EXCLUDED");
    const message = send.mock.calls[0][0].input.Message;
    expect(message.Subject.Data).toBe("Confirm: email me when Lebanon changes");
    expect(message.Body.Text.Data).toContain("email you only when Lebanon's FATF status");
  });

  it("stops after five confirmation emails to one address in an hour, even for the same page", async () => {
    sql.mockImplementation(async (...call: unknown[]) => [{ count: text(call).includes("monitor_delivery_log") ? 5 : 1 }]);
    const res = response();
    await subscribe({ method: "POST", body: { kind: "page_watch", email: "a@example.com", scope: { path: "/countries/lebanon" } } } as any, res);
    expect(res.statusCode).toBe(429);
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a page that cannot be watched and sends nothing", async () => {
    const res = await request({ kind: "page_watch", email: "a@example.com", scope: { path: "/countries/atlantis" } });
    expect(res.statusCode).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("the daily check on a watched country", () => {
  const run = async (scope: object) => {
    sql.mockImplementation(async (...call: unknown[]) => text(call).includes("WHERE status = 'active'")
      ? [{ id: "m", email: "a@example.com", label: "Lebanon", scope, frequency: "daily", management_token: "tok", last_run_at: null }] : []);
    const res = response();
    await processMonitors({ method: "GET", query: {}, headers: { authorization: "Bearer s" } } as any, res);
    const update = sql.mock.calls.find((call) => text(call).includes("'{baseline}'"))!;
    return { res, saved: JSON.parse((update[1] as string[])[1]) };
  };
  const today = countrySnapshot(getCountryByIso2("LB")!);

  it("records today's answers first and sends nothing", async () => {
    const { res, saved } = await run({ path: "/countries/lebanon" });
    expect(res.body).toMatchObject({ processed: 1, notified: 0, failed: 0 });
    expect(saved.LB).toEqual(today);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("sends nothing when the page says the same thing", async () => {
    expect((await run({ path: "/countries/lebanon", baseline: { LB: today } })).res.body.notified).toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("emails before and after about that country only, with a one-click unsubscribe", async () => {
    const { res } = await run({ path: "/countries/lebanon", baseline: { LB: { ...today, fatf: "Not currently listed" } } });
    expect(res.body.notified).toBe(1);
    const item = enqueue.mock.calls[0][1] as any;
    expect(item).toMatchObject({ recipient: "a@example.com", cadence: "daily", subject: "Lebanon: FATF status changed" });
    expect(item.text).toContain("Previously: Not currently listed");
    expect(item.html).toContain("action=unsubscribe");
    expect(sql.mock.calls.some((call) => text(call).includes("all_regulatory_fines"))).toBe(false);
  });
});

describe("confirming", () => {
  it("records which kind of page the reader signed up from, then opens their settings", async () => {
    sql.mockResolvedValue([{ management_token: "m-token", frequency: "daily", path: "/countries/compare/afghanistan-vs-north-korea" }]);
    const redirect = vi.fn();
    await verify({ method: "GET", query: { token: "3f2b8c1a-1111-4222-8333-444455556666" } } as any, { ...response(), redirect } as any);
    expect(vi.mocked(recordProductFunnelEvent).mock.lastCall?.[0]).toMatchObject({
      eventName: "monitor_verified", dimensions: { surface: "watch_comparison", frequency: "daily" },
    });
    expect(redirect.mock.calls[0][0]).toContain("/monitor?token=m-token&status=verified");
  });
});

describe("coming back after unsubscribing", () => {
  it("starts from today, not from the last time the old watch ran", async () => {
    sql.mockResolvedValue([{ count: 0, id: "m1", status: "pending", verification_token: "t" }]);
    await subscribe({ method: "POST", body: { kind: "page_watch", email: "a@example.com", scope: { path: "/regulators/bafin" } } } as any, response());
    const insert = sql.mock.calls.find((call) => text(call).includes("ON CONFLICT"))!;
    expect(text(insert)).toMatch(/last_run_at = CASE WHEN monitor_profiles\.status IN \('active', 'paused'\) THEN monitor_profiles\.last_run_at ELSE NULL END/);
  });
});
