import { describe, expect, it } from "vitest";
import { onlyNew } from "../../corrections/onlyNew.js";

describe("applying only the new corrections", () => {
  it("keeps entries that were added or changed, in every list", () => {
    const before = { corrections: [{ id: "a", newAmount: 1 }, { id: "b", newAmount: 2 }] };
    const data = { corrections: [{ id: "a", newAmount: 1 }, { id: "b", newAmount: 3 }, { id: "c", newAmount: 4 }], recordRepairs: [{ id: "d" }] };
    expect(onlyNew(data, before)).toEqual({ corrections: [{ id: "b", newAmount: 3 }, { id: "c", newAmount: 4 }], recordRepairs: [{ id: "d" }] });
  });
});
