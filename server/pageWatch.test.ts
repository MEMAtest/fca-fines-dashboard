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

import { dispatchEmailDigests } from "./services/emailDigestDispatch.js";
import subscribe from "../api/monitors/subscribe.js";
import manage from "../api/monitors/manage.js";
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

describe("a list of countries", () => {
  const today = Object.fromEntries(["GB", "LB", "PA"].map((iso2) => [iso2, countrySnapshot(getCountryByIso2(iso2)!)]));
  const run = async (scope: object, frequency = "daily", more: object = {}) => {
    sql.mockImplementation(async (...call: unknown[]) => text(call).includes("WHERE status = 'active'")
      ? [{ id: "m", email: "a@example.com", label: "x", scope, frequency, management_token: "tok", last_run_at: null, ...more }] : []);
    const res = response();
    await processMonitors({ method: "GET", query: {}, headers: { authorization: "Bearer s" } } as any, res);
    return res;
  };

  it("sends one email for the whole list, with what changed and why", async () => {
    const baseline = { ...today, LB: { ...today.LB, euHighRisk: "Not on the EU high-risk list" }, PA: { ...today.PA, fatf: "Grey list" } };
    expect((await run({ path: "/watchlist/gb-lb-pa", baseline })).body.notified).toBe(1);
    expect(enqueue).toHaveBeenCalledTimes(1);
    const item = enqueue.mock.calls[0][1] as any;
    expect(item.subject).toBe("Your list of 3 countries: 2 changes");
    expect(item.text).toContain("2 changes in 2 countries on your list of 3 countries");
    expect(item.text).toContain("Why: The listing took effect on 5 August 2025.");
    expect(item.text).not.toContain("United Kingdom");
    expect(item.text).toContain("/watchlist#gb-lb-pa");
  });

  it("starts a newly added country from today, without an email", async () => {
    expect((await run({ path: "/watchlist/gb-pa", baseline: { GB: today.GB } })).body.notified).toBe(0);
    const update = sql.mock.calls.find((call) => text(call).includes("'{baseline}'"))!;
    expect(Object.keys(JSON.parse((update[1] as string[])[1]))).toEqual(["GB", "PA"]);
  });

  const save = async (list: string, rows: { current?: object; same?: object }) => {
    sql.mockImplementation(async (...call: unknown[]) => {
      const statement = text(call);
      if (statement.includes("scope->>'path' AS path")) return rows.current ? [rows.current] : [];
      if (statement.includes("SELECT id::text, status")) return rows.same ? [rows.same] : [];
      return [{ id: "1" }];
    });
    const res = response();
    await manage({ method: "PATCH", query: { token: "3f2b8c1a-1111-4222-8333-444455556666" }, body: { list } } as any, res);
    return res;
  };
  const current = { id: "1", email: "a@example.com", path: "/watchlist/gb" };

  it("saves a changed list under its new address", async () => {
    const res = await save("/watchlist/pa-gb", { current });
    expect(res.statusCode).toBe(200);
    const update = sql.mock.calls.find((call) => text(call).includes("jsonb_set(scope, '{path}'"))!;
    expect(update).toContain("/watchlist/gb-pa");
    expect(update).toContain("your list of 2 countries");
  });
  it("refuses an empty list, another kind of page, and a list already watched", async () => {
    expect((await save("/watchlist", { current })).statusCode).toBe(400);
    expect((await save("/countries/lebanon", { current })).statusCode).toBe(400);
    expect((await save("/watchlist/gb-pa", { current: { ...current, path: "/countries/lebanon" } })).statusCode).toBe(400);
    expect((await save("/watchlist/gb-pa", { current, same: { id: "2", status: "active" } })).statusCode).toBe(409);
    expect((await save("/watchlist/gb-pa", {})).statusCode).toBe(404);
  });

  it("queues December once across a date change and sends one branded digest in the January window", async () => {
    for (const name of ["INTERNAL_DIGEST_EMAIL", "OPS_ALERT_EMAIL", "ALERT_EMAIL", "SES_FROM_EMAIL"]) vi.stubEnv(name, "");
    const nextMorning = new Date("2027-01-02T07:15:00Z");
    vi.useFakeTimers({ now: new Date("2027-01-01T08:20:00Z"), toFake: ["Date"] });
    try {
      const scope = { path: "/countries/score-updates", lastUpdate: "2026-11" };
      await run(scope, "monthly");
      vi.setSystemTime(new Date("2027-01-02T08:20:00Z"));
      await run(scope, "monthly");
      const [first, retry] = enqueue.mock.calls.map(call => call[1] as any);
      expect(first).toMatchObject({ audience: "customer", eligibleLocalDate: "2027-01-01", cadence: "daily" });
      expect(retry).toEqual(first);
      let claimed = false;
      sql.mockImplementation(async (...call: unknown[]) => {
        if (text(call).includes("SELECT id, recipient")) return [{
          ...first, id: "1", text_body: first.text, html_body: first.html,
        }];
        if (text(call).includes("INSERT INTO public.email_digest_deliveries")) {
          expect(text(call)).toContain("ON CONFLICT (recipient, local_date) DO NOTHING");
          if (claimed) return [];
          claimed = true;
          return [{ id: "delivery" }];
        }
        return [];
      });
      const options = { sql: sql as any, now: nextMorning };
      expect((await dispatchEmailDigests(options)).results[0]).toMatchObject({ sent: true, items: 1 });
      expect((await dispatchEmailDigests(options)).results).toEqual([]);
      expect(send).toHaveBeenCalledTimes(1);
      const message = send.mock.calls[0][0].input;
      expect(message.Source).toMatch(/^RegActions </);
      expect(message.Message.Body.Html.Data).toContain("December 2026");
      expect(message.Message.Body.Html.Data).toContain("action=unsubscribe");
    } finally { vi.useRealTimers(); vi.unstubAllEnvs(); }
  });

  it("sends the score update once a month has finished, never on the first run", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-02T08:20:00Z"), toFake: ["Date"] });
    try {
      expect((await run({ path: "/countries/score-updates" }, "monthly")).body.notified).toBe(0);
      expect((await run({ path: "/countries/score-updates", lastUpdate: "2026-12" }, "monthly")).body.notified).toBe(0);
      expect(enqueue).not.toHaveBeenCalled();
      expect((await run({ path: "/countries/score-updates", lastUpdate: "2026-11" }, "monthly")).body.notified).toBe(1);
      // Joined on the last day of the month, after that day's check.
      expect((await run({ path: "/countries/score-updates" }, "monthly", { created_at: new Date("2026-12-31T20:00:00Z") })).body.notified).toBe(1);
      expect((await run({ path: "/countries/score-updates" }, "monthly", { created_at: new Date("2027-01-01T20:00:00Z") })).body.notified).toBe(0);
    } finally { vi.useRealTimers(); }
    const item = enqueue.mock.calls[0][1] as any;
    expect(item).toMatchObject({ cadence: "daily", subject: "Country scores, December 2026: 8 moves" });
    expect(item.text).toContain("6.7 to 8.2 out of 10");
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
