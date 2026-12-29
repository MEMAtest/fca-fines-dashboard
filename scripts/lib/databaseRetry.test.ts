import { describe, expect, it, vi } from "vitest";
import { withDatabaseRetry } from "./databaseRetry.js";

const timedOut = () => Object.assign(new Error("connect ETIMEDOUT 10.0.0.1:5432"), { code: "ETIMEDOUT" });

describe("waiting for the database", () => {
  it("tries again after a connection timeout, waiting longer each time", async () => {
    const sleep = vi.fn(async () => {});
    const open = vi.fn().mockRejectedValueOnce(timedOut()).mockRejectedValueOnce(timedOut()).mockResolvedValue("open");
    await expect(withDatabaseRetry(open, { sleep })).resolves.toBe("open");
    expect(sleep.mock.calls).toEqual([[5_000], [15_000]]);
  });

  it("gives up in the end, and reports any other fault at once", async () => {
    const sleep = vi.fn(async () => {});
    const never = vi.fn().mockRejectedValue(timedOut());
    await expect(withDatabaseRetry(never, { sleep })).rejects.toThrow("ETIMEDOUT");
    expect(never).toHaveBeenCalledTimes(5);
    const wrong = vi.fn().mockRejectedValue(new Error("password authentication failed"));
    await expect(withDatabaseRetry(wrong, { sleep })).rejects.toThrow("password");
    expect(wrong).toHaveBeenCalledTimes(1);
  });
});
