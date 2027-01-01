import { afterEach, describe, expect, it, vi } from "vitest";
import type { SqlClient } from "../db.js";
import { findNetwork } from "./visitNetwork.js";

const answering = (rows: unknown[]) => vi.fn().mockResolvedValue(rows) as unknown as SqlClient & ReturnType<typeof vi.fn>;
afterEach(() => vi.restoreAllMocks());

describe("finding whose network a visit came from", () => {
  it("looks up the visitor's own address, old and new style", async () => {
    const sql = answering([{ kind: "firm", name: "HSBC Bank plc" }]);
    expect(await findNetwork(sql, { "x-forwarded-for": "192.0.2.7, 10.0.0.1" })).toEqual({ kind: "firm", name: "HSBC Bank plc" });
    await findNetwork(sql, { "x-forwarded-for": "::ffff:192.0.2.8" });
    await findNetwork(sql, { "x-forwarded-for": "2001:db8::1" });
    expect(sql.mock.calls.map((call) => call[1])).toEqual([["192.0.2.7"], ["192.0.2.8"], ["2001:db8::1"]]);
  });

  it("does not look when the browser asks not to be followed, or there is no address", async () => {
    const sql = answering([]);
    expect(await findNetwork(sql, { "x-forwarded-for": "192.0.2.7", dnt: "1" })).toBeNull();
    expect(await findNetwork(sql, { "x-forwarded-for": "192.0.2.7", "sec-gpc": "1" })).toBeNull();
    expect(await findNetwork(sql, { "x-forwarded-for": "not an address" })).toBeNull();
    expect(await findNetwork(sql, {})).toBeNull();
    expect(sql).not.toHaveBeenCalled();
  });

  it("never stops a page being counted, and never writes the address in a log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sql = vi.fn().mockRejectedValue(Object.assign(new Error('bad value "192.0.2.7"'), { code: "42P01" })) as unknown as SqlClient;
    expect(await findNetwork(sql, { "x-forwarded-for": "192.0.2.7" })).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain("192.0.2.7");
  });
});
