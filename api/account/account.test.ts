import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

/** An in-memory stand-in that answers exactly the statements the handlers send. */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const state = {
    codes: [] as Row[], members: [] as Row[], log: [] as Row[], digest: new Map<string, Row>(),
    rate: new Map<string, number>(), failing: null as RegExp | null, statements: [] as string[],
  };
  const sql = async (text: string, params: unknown[] = []): Promise<Row[]> => {
    state.statements.push(text);
    if (state.failing?.test(text)) throw new Error("database down");
    const s = text.replace(/\s+/g, " ").trim();
    if (s.startsWith("INSERT INTO export_code_rate")) {
      const key = String(params[0]);
      state.rate.set(key, (state.rate.get(key) ?? 0) + 1);
      return [{ sent: state.rate.get(key) }];
    }
    if (s.startsWith("DELETE FROM")) return [];
    if (s.startsWith("UPDATE export_sign_in_codes SET consumed_at = NOW() WHERE email")) {
      state.codes.filter((c) => c.email === params[0] && !c.consumed_at).forEach((c) => { c.consumed_at = new Date(); });
      return [];
    }
    if (s.startsWith("INSERT INTO export_sign_in_codes")) {
      const [email, code_hash, name, organisation, weekly_digest, expires_at] = params;
      state.codes.push({ id: state.codes.length + 1, email, code_hash, name, organisation, weekly_digest, expires_at, attempts: 0, consumed_at: null });
      return [];
    }
    if (s.startsWith("UPDATE export_sign_in_codes SET attempts = attempts + 1")) {
      const row = state.codes.filter((c) => c.email === params[0] && !c.consumed_at).slice(-1)[0];
      if (!row || new Date(String(row.expires_at)).getTime() <= Date.now() || Number(row.attempts) >= Number(params[1])) return [];
      row.attempts = Number(row.attempts) + 1;
      return [{ ...row }];
    }
    if (s.startsWith("UPDATE export_sign_in_codes SET attempts = attempts - 1")) {
      const row = state.codes.find((c) => c.id === params[0])!;
      row.attempts = Number(row.attempts) - 1;
      return [];
    }
    if (s.startsWith("UPDATE export_sign_in_codes SET consumed_at = NOW() WHERE id")) {
      const row = state.codes.find((c) => c.id === params[0] && !c.consumed_at);
      if (!row) return [];
      row.consumed_at = new Date();
      return [{ id: row.id }];
    }
    if (s.startsWith("SELECT name, organisation FROM export_members")) return state.members.filter((m) => m.email === params[0]);
    if (s.startsWith("INSERT INTO export_members")) {
      const [email, name, organisation, weekly_digest] = params;
      let member = state.members.find((m) => m.email === email);
      if (!member) state.members.push(member = { id: state.members.length + 1, email, name, organisation, weekly_digest });
      else member.weekly_digest = member.weekly_digest || weekly_digest;
      return [{ id: member.id }];
    }
    if (s.startsWith("INSERT INTO digest_subscriptions")) {
      state.digest.set(String(params[0]), { frequency: "weekly", status: "active" });
      return [];
    }
    if (s.startsWith("SELECT email FROM export_members")) return state.members.filter((m) => m.id === params[0]);
    if (s.startsWith("UPDATE export_members SET last_export_at")) return state.members.filter((m) => m.id === params[0]);
    if (s.startsWith("INSERT INTO export_log")) {
      const [member_id, what, format, row_count, page_path] = params;
      state.log.push({ member_id, what, format, row_count, page_path });
      return [];
    }
    throw new Error(`Unexpected statement: ${s}`);
  };
  return { state, sql };
});

const mail = vi.hoisted(() => ({ sent: [] as Array<{ to: string; subject: string }>, fail: false }));

vi.mock("../../server/db.js", () => ({ getSqlClient: () => db.sql }));
vi.mock("@aws-sdk/client-ses", () => ({
  SendEmailCommand: class { constructor(public input: unknown) {} },
  SESClient: class {
    async send(command: { input: { Destination: { ToAddresses: string[] }; Message: { Subject: { Data: string } } } }) {
      if (mail.fail) throw new Error("SES down");
      mail.sent.push({ to: command.input.Destination.ToAddresses[0], subject: command.input.Message.Subject.Data });
    }
  },
}));

import start from "./start.js";
import verify from "./verify.js";
import session from "./session.js";
import signOut from "./sign-out.js";
import record from "./export.js";

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;

async function call(handler: Handler, body?: unknown, options: { cookie?: string; ip?: string; method?: string } = {}) {
  const out = { status: 0, body: undefined as Record<string, unknown> | undefined, headers: {} as Record<string, string> };
  const res = {
    setHeader(name: string, value: string) { out.headers[name] = value; return res; },
    status(code: number) { out.status = code; return res; },
    json(value: Record<string, unknown>) { out.body = value; return res; },
  } as unknown as VercelResponse;
  const req = {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    body,
    headers: { "x-forwarded-for": options.ip ?? "192.0.2.10", cookie: options.cookie },
    socket: {},
  } as unknown as VercelRequest;
  await handler(req, res);
  return out;
}

const EMAIL = "alex@example.test";
const lastCode = () => mail.sent[mail.sent.length - 1].subject.slice(0, 6);
const wrong = () => (lastCode() === "000000" ? "111111" : "000000");
const begin = async (extra: object = {}, options = {}) => call(start, { email: EMAIL, ...extra }, options);
const details = { name: "Alex Example", organisation: "Example Ltd" };
const cookieFrom = (reply: { headers: Record<string, string> }) => reply.headers["Set-Cookie"].split(";")[0];
async function signUp(extra: object = {}) {
  await begin(extra);
  return call(verify, { email: EMAIL, code: lastCode(), ...details });
}

beforeEach(() => {
  Object.assign(db.state, { codes: [], members: [], log: [], digest: new Map(), rate: new Map(), failing: null, statements: [] });
  mail.sent = [];
  mail.fail = false;
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("POST /api/account/start", () => {
  it("emails a 6-digit code and keeps only a keyed hash of it", async () => {
    const reply = await begin({ email: "  Alex@Example.TEST " });
    expect(reply).toMatchObject({ status: 200, body: { ok: true } });
    expect(mail.sent).toEqual([{ to: EMAIL, subject: expect.stringMatching(/^\d{6} is your RegActions code$/) }]);
    expect(db.state.codes[0]).toMatchObject({ email: EMAIL, code_hash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(JSON.stringify(db.state.codes)).not.toContain(lastCode());
    const minutes = (new Date(String(db.state.codes[0].expires_at)).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14.9);
    expect(minutes).toBeLessThanOrEqual(15);
    expect([...db.state.rate.keys()].join()).not.toContain("example");
    expect([...db.state.rate.keys()].join()).not.toContain("192.0.2.10");
  });

  it("answers the same, and never reads the members, whether or not the address is registered", async () => {
    await signUp();
    db.state.statements = [];
    const known = await begin({}, { ip: "192.0.2.11" });
    const unknown = await call(start, { email: "new@example.test" }, { ip: "192.0.2.12" });
    expect(known.status).toBe(unknown.status);
    expect(known.body).toEqual(unknown.body);
    expect(db.state.statements.filter((s) => /\b(FROM|INTO|UPDATE) export_members\b/.test(s) && !s.includes("DELETE"))).toEqual([]);
  });

  it("limits codes to five an hour for one address and for one network", async () => {
    for (let i = 0; i < 5; i += 1) expect((await begin({}, { ip: `198.51.100.${i}` })).status).toBe(200);
    const sixth = await begin({}, { ip: "198.51.100.9" });
    expect(sixth).toMatchObject({ status: 429, body: { error: "too_many_codes" }, headers: { "Retry-After": "3600" } });
    for (let i = 0; i < 5; i += 1) await call(start, { email: `p${i}@example.test` }, { ip: "203.0.113.7" });
    expect((await call(start, { email: "p9@example.test" }, { ip: "203.0.113.7" })).status).toBe(429);
    expect(mail.sent).toHaveLength(10);
  });

  it("sends nothing when the limit cannot be checked", async () => {
    db.state.failing = /export_code_rate/;
    expect((await begin()).status).toBe(503);
    expect(mail.sent).toEqual([]);
  });

  it("sends nothing without the server secret, or to a bot, or to a bad address", async () => {
    expect((await begin({ website: "https://spam.example" })).status).toBe(200);
    expect((await call(start, { email: "nope" })).status).toBe(400);
    expect((await begin({}, { method: "GET" })).status).toBe(405);
    vi.stubEnv("CRON_SECRET", "");
    expect((await begin()).status).toBe(503);
    expect(mail.sent).toEqual([]);
    expect(db.state.codes).toEqual([]);
  });

  it("says so when the email cannot be sent", async () => {
    mail.fail = true;
    expect(await begin()).toMatchObject({ status: 502, body: { error: "email_failed" } });
  });
});

describe("POST /api/account/verify", () => {
  it("signs a new person up once the details are in, and the code works only once", async () => {
    await begin();
    const code = lastCode();
    const asks = await call(verify, { email: EMAIL, code });
    expect(asks).toMatchObject({ status: 200, body: { needsDetails: true } });
    expect(asks.headers["Set-Cookie"]).toBeUndefined();
    expect(db.state.codes[0]).toMatchObject({ attempts: 0, consumed_at: null });
    const done = await call(verify, { email: EMAIL, code, ...details });
    expect(done).toMatchObject({ status: 200, body: { signedIn: true, email: EMAIL } });
    expect(done.headers["Set-Cookie"]).toMatch(/^ra_account=v1\.1\.\d+\.[0-9a-f]{64}; Path=\/api\/account; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
    expect(db.state.members).toEqual([expect.objectContaining({ email: EMAIL, ...details })]);
    expect(await call(verify, { email: EMAIL, code, ...details })).toMatchObject({ status: 400, body: { error: "code_expired" } });
  });

  it("asks a returning person for the code only, and does not overwrite their details", async () => {
    await signUp();
    await begin({ name: "Someone Else", organisation: "Other" });
    const reply = await call(verify, { email: EMAIL, code: lastCode() });
    expect(reply.body).toMatchObject({ signedIn: true });
    expect(db.state.members).toEqual([expect.objectContaining(details)]);
  });

  it("lets only one of two simultaneous uses of a code through", async () => {
    await begin();
    const body = { email: EMAIL, code: lastCode(), ...details };
    const replies = await Promise.all([call(verify, body), call(verify, body)]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it("stops after five wrong tries, even for the right code", async () => {
    await begin();
    for (let i = 0; i < 4; i += 1) expect((await call(verify, { email: EMAIL, code: wrong() })).body).toMatchObject({ error: "wrong_code" });
    expect((await call(verify, { email: EMAIL, code: wrong() })).body).toMatchObject({ error: "too_many_tries" });
    expect((await call(verify, { email: EMAIL, code: lastCode(), ...details })).status).toBe(400);
    expect(db.state.members).toEqual([]);
  });

  it("refuses an expired code and an older code", async () => {
    await begin();
    const first = lastCode();
    await begin();
    if (first !== lastCode()) expect((await call(verify, { email: EMAIL, code: first, ...details })).status).toBe(400);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 16 * 60_000);
    expect(await call(verify, { email: EMAIL, code: lastCode(), ...details })).toMatchObject({ status: 400, body: { error: "code_expired" } });
  });

  it("joins the weekly digest only when the box was ticked, and only after the code", async () => {
    await signUp();
    expect(db.state.digest.size).toBe(0);
    await begin({ weeklyDigest: true });
    expect(db.state.digest.size).toBe(0);
    await call(verify, { email: EMAIL, code: lastCode() });
    expect(db.state.digest.get(EMAIL)).toEqual({ frequency: "weekly", status: "active" });
    expect(mail.sent.every((m) => m.subject.includes("code"))).toBe(true);
  });
});

describe("the signed-in cookie", () => {
  it("is read back by session and export, and records what was taken without the query", async () => {
    const cookie = cookieFrom(await signUp());
    expect((await call(session, undefined, { cookie })).body).toEqual({ signedIn: true, email: EMAIL });
    const reply = await call(record, { what: "fines records", format: "csv", rows: 12, path: "/fines?q=a+name" }, { cookie });
    expect(reply).toMatchObject({ status: 200, body: { ok: true, email: EMAIL } });
    expect(db.state.log).toEqual([{ member_id: 1, what: "fines records", format: "csv", row_count: 12, page_path: "/fines" }]);
  });

  it("is refused when changed, signed with another secret, expired or for a deleted person", async () => {
    const cookie = cookieFrom(await signUp());
    const asked = { what: "fatf list", format: "csv", rows: 1, path: "/countries" };
    const refused = async (value?: string) => {
      expect((await call(record, asked, { cookie: value })).status).toBe(401);
      expect((await call(session, undefined, { cookie: value })).body).toEqual({ signedIn: false });
    };
    await refused(undefined);
    await refused(cookie.replace("v1.1.", "v1.2."));
    await refused(`${cookie.slice(0, -1)}${cookie.endsWith("0") ? "1" : "0"}`);
    vi.stubEnv("CRON_SECRET", "another-secret");
    await refused(cookie);
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 181 * 24 * 3_600_000);
    await refused(cookie);
    vi.useRealTimers();
    db.state.members = [];
    await refused(cookie);
    expect(db.state.log).toEqual([]);
  });

  it("does not say yes when the export cannot be recorded", async () => {
    const cookie = cookieFrom(await signUp());
    db.state.failing = /export_log/;
    expect((await call(record, { what: "fatf list", format: "csv", rows: 1, path: "/x" }, { cookie })).status).toBe(503);
  });

  it("is cleared by signing out", async () => {
    const reply = await call(signOut, {});
    expect(reply.headers["Set-Cookie"]).toBe("ra_account=; Path=/api/account; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
  });
});
