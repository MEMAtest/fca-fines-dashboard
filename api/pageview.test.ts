import type { VercelRequest, VercelResponse } from "@vercel/node";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordPageview } from "../server/services/analytics.js";
import { findNetwork } from "../server/services/visitNetwork.js";
import handler from "./pageview.js";

vi.mock("../server/db.js", () => ({ getSqlClient: () => vi.fn() }));
vi.mock("../server/services/analytics.js", () => ({ recordPageview: vi.fn() }));
vi.mock("../server/services/visitNetwork.js", () => ({ findNetwork: vi.fn() }));

const BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";
async function open(query: Record<string, string>, headers: Record<string, string> = {}) {
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), end: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  await handler({ method: "GET", query, headers: { "user-agent": BROWSER, ...headers } } as unknown as VercelRequest, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(204);
}
beforeEach(() => vi.clearAllMocks());

describe("counting a page view", () => {
  it("keeps the firm whose network it came from", async () => {
    const network = { kind: "firm" as const, name: "HSBC Bank plc" };
    vi.mocked(findNetwork).mockResolvedValue(network);
    await open({ path: "/fines?year=2026" });
    expect(recordPageview).toHaveBeenCalledWith("/fines", BROWSER, expect.objectContaining({ network, team: false }));
  });

  it("marks the browser as ours when RUNway says so", async () => {
    await open({ team: "1" }, { referer: "https://memaconsultants.com/" });
    expect(recordPageview).toHaveBeenCalledWith("/ops", BROWSER, expect.objectContaining({ network: null, team: true }));
    expect(findNetwork).not.toHaveBeenCalled();
  });

  it.each(["https://elsewhere.example/", "https://memaconsultants.com.elsewhere.example/", ""])("takes no notice of anybody else saying so (%s)", async (referer) => {
    await open({ team: "1" }, { referer });
    expect(recordPageview).not.toHaveBeenCalled();
  });
});
