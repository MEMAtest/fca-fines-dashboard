import { describe, expect, it, vi } from "vitest";
import { collectCmvmSearchResults, type CmvmWorkerRun } from "../scrapeCmvm.js";

const page = (...ids: string[]) => JSON.stringify(JSON.stringify({
  data: { Results: { List: ids.map((id) => ({ Titulo: `Contraordenação ${id}`, DataPublicacao: "2023-10-06T00:00:00", Encrypted: id })) } },
}));

describe("a CMVM search that stalls after its first page", () => {
  it("is repeated once, and the pages from both are kept once each", async () => {
    const worker = vi.fn<(query: string, limit: number | null) => Promise<CmvmWorkerRun>>()
      .mockResolvedValueOnce({ stdout: page("a", "b"), stoppedEarly: true })
      .mockResolvedValueOnce({ stdout: `${page("b", "c")}\n${page("d")}`, stoppedEarly: true });
    const results = await collectCmvmSearchResults("coima", null, worker);
    expect(results.map((entry) => entry.encrypted)).toEqual(["a", "b", "c", "d"]);
    expect(worker).toHaveBeenCalledTimes(2);
  });

  it("keeps the first pages when the repeat fails", async () => {
    const worker = vi.fn<(query: string, limit: number | null) => Promise<CmvmWorkerRun>>()
      .mockResolvedValueOnce({ stdout: page("a"), stoppedEarly: true })
      .mockRejectedValueOnce(new Error("Timed out"));
    expect((await collectCmvmSearchResults("coima", null, worker)).map((entry) => entry.encrypted)).toEqual(["a"]);
  });

  it("is not repeated when it reached the last page", async () => {
    const worker = vi.fn<(query: string, limit: number | null) => Promise<CmvmWorkerRun>>()
      .mockResolvedValue({ stdout: page("a"), stoppedEarly: false });
    await collectCmvmSearchResults("coima", null, worker);
    expect(worker).toHaveBeenCalledTimes(1);
  });
});
