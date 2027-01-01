import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveVisitorSnapshot } from "../../server/services/visitorSnapshot.js";
import handler from "./visitor-report.js";

vi.mock("../../server/db.js", () => ({ getSqlClient: () => vi.fn() }));
vi.mock("../../server/services/visitorSnapshot.js", () => ({ saveVisitorSnapshot: vi.fn() }));

async function call(authorization?: string) {
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  await handler({ headers: { authorization } } as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
}
beforeEach(() => { vi.stubEnv("CRON_SECRET", "test-only"); vi.clearAllMocks(); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("saving the visitor report", () => {
  it("runs only for the scheduler", async () => {
    for (const sent of [undefined, "", "Bearer wrong"]) expect((await call(sent)).status).toHaveBeenCalledWith(401);
    expect(saveVisitorSnapshot).not.toHaveBeenCalled();
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toHaveBeenCalledWith(401);
  });

  it("says when it is done and when it failed", async () => {
    vi.mocked(saveVisitorSnapshot).mockResolvedValueOnce({ visits: 3, months: 13 });
    expect((await call("Bearer test-only")).json).toHaveBeenCalledWith({ visits: 3, months: 13 });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(saveVisitorSnapshot).mockRejectedValueOnce(new Error("down"));
    expect((await call("Bearer test-only")).status).toHaveBeenCalledWith(503);
  });
});
