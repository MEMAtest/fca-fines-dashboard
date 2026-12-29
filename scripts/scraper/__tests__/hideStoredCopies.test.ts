import { describe, expect, it } from "vitest";
import { planCopies, type StoredCopy } from "../../corrections/hideStoredCopies.js";

const copy = (id: string, over: Partial<StoredCopy> = {}): StoredCopy => ({ id, regulator: "SEC", party: "Example Ltd", date: "2024-01-08", page: "https://a", hidden: false, ...over });

describe("hiding stored twins of a record that was read", () => {
  it("keeps the record that was read and hides its twins", () => {
    expect(planCopies([copy("read"), copy("twin", { party: "example  ltd" })], new Set(["read"]), new Map())).toEqual([{ id: "twin", regulator: "SEC", keep: "read" }]);
  });

  it("hides the twins of a record hidden by hand, naming its stand-in", () => {
    expect(planCopies([copy("gone", { hidden: true }), copy("twin")], new Set(), new Map([["gone", "other"]]))).toEqual([{ id: "twin", regulator: "SEC", keep: "other" }]);
  });

  it("leaves alone other cases, records nobody read, and records without a page", () => {
    const rows = [copy("read"), copy("other", { date: "2024-01-09" }), copy("party", { party: "B" }), copy("x", { page: "" }), copy("y", { page: "" })];
    expect(planCopies(rows, new Set(["read", "x"]), new Map())).toEqual([]);
    expect(planCopies([copy("a"), copy("b")], new Set(), new Map())).toEqual([]);
    expect(planCopies([copy("a"), copy("b")], new Set(["a", "b"]), new Map())).toEqual([]);
  });
});
