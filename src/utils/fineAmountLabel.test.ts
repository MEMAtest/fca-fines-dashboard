import { describe, expect, it } from "vitest";
import type { FineRecord } from "../types.js";
import { describeFineAmount } from "./fineAmountLabel.js";

const label = (fields: Partial<FineRecord>) => describeFineAmount({ amount: 0, ...fields } as FineRecord);

describe("describeFineAmount", () => {
  it("shows a figure only for a disclosed fine", () => {
    expect(label({ amount: 76400, monetary_penalty_status: "disclosed" })).toMatchObject({ state: "disclosed", value: expect.stringContaining("£") });
  });

  it("never calls an unknown, hidden or unchecked amount non-monetary", () => {
    expect(label({ amount: 5, requires_amount_review: true, monetary_penalty_status: "disclosed" }).value).toBe("Fine amount under review");
    expect(label({ amount_disclosed: false }).value).toBe("Amount not disclosed");
    expect(label({ monetary_penalty_status: "unknown" }).value).toBe("Fine details unavailable");
    expect(label({ monetary_penalty_status: "none" }).value).toBe("Non-monetary");
  });
});
