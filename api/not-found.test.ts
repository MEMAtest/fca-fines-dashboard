import { describe, expect, it, vi } from "vitest";
import { findMovedCase } from "../server/services/fcaFineMovedCase.js";
import handler from "./not-found.js";

describe("not-found fallback", () => {
  it("returns a crawler-safe HTTP 404", async () => {
    const send = vi.fn();
    const status = vi.fn(() => ({ send }));
    const setHeader = vi.fn();
    await handler({} as never, { setHeader, status } as never);
    expect(status).toHaveBeenCalledWith(404);
    expect(setHeader).toHaveBeenCalledWith("X-Robots-Tag", "noindex, follow");
    expect(send.mock.calls[0]?.[0]).toContain('<meta name="robots" content="noindex, follow"');
  });
});

const at = (year: number, firm: string, caseId: string) => ({ year, firm, caseId });
const NEW = "e0156fd6-face-419b-8264-02f387a49065", OTHER = "7806dfc6-172d-418a-a50e-a91802e64cb2";

describe("a fine whose address has changed", () => {
  it("is found by its year and firm", () => {
    const cases = [at(2013, "Clydesdale Bank plc", NEW), at(2015, "Clydesdale Bank plc", OTHER)];
    expect(findMovedCase(cases, "2013", "clydesdale-bank-plc")).toBe(`/fca-fines/2013/clydesdale-bank-plc/${NEW}`);
  });

  it("is not guessed when it could be two fines, another year or another firm", () => {
    const two = [at(2013, "UBS AG", NEW), at(2013, "UBS AG", OTHER)];
    expect(findMovedCase(two, "2013", "ubs-ag")).toBeNull();
    expect(findMovedCase(two.slice(1), "2014", "ubs-ag")).toBeNull();
    expect(findMovedCase(two, "2013", "made-up")).toBeNull();
  });
});
