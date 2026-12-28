import { describe, expect, it, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";

vi.mock("./fcaFines.js", () => ({ listFines: vi.fn(async () => [{ firm_individual: "Example" }]) }));
vi.mock("./ukEnforcement.js", () => ({ listUKEnforcementActions: vi.fn(async () => ({ results: [{}] })) }));
vi.mock("./siteRateLimit.js", () => ({ siteRateAllowed: vi.fn(async () => true) }));

import { issueSiteToken, SITE_TOKEN_COOKIE } from "./siteToken.js";
import openFines from "../../api/fca-fines/list.js";
import siteFines from "../../api/site/fca-fines/list.js";
import openUk from "../../api/uk-enforcement/search.js";
import siteUk from "../../api/site/uk-enforcement/search.js";

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;
async function call(handler: Handler, headers: Record<string, string> = {}) {
  const state = { status: 200, body: null as unknown, headers: new Map<string, string>() };
  const res = {
    setHeader(name: string, value: string) { state.headers.set(name, value); return res; },
    status(code: number) { state.status = code; return res; },
    json(body: unknown) { state.body = body; return res; },
  } as unknown as VercelResponse;
  await handler({ method: "GET", headers, query: { limit: "5000" }, socket: {} } as unknown as VercelRequest, res);
  return state;
}

describe("whole-list routes", () => {
  vi.stubEnv("CRON_SECRET", "test-secret");
  const cookie = `${SITE_TOKEN_COOKIE}=${issueSiteToken()}`;

  it.each([["FCA fines", openFines], ["UK actions", openUk]])("%s: the open address needs a registered key, even with a page's cookie", async (_name, handler) => {
    expect(await call(handler)).toMatchObject({ status: 401, body: { error: "registration_required" } });
    expect((await call(handler, { cookie })).status).toBe(401);
  });

  it.each([["FCA fines", siteFines], ["UK actions", siteUk]])("%s: our own pages need the short-lived cookie, and nothing is cached for others", async (_name, handler) => {
    expect(await call(handler)).toMatchObject({ status: 401, body: { error: "site_token_required" } });
    const allowed = await call(handler, { cookie });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
