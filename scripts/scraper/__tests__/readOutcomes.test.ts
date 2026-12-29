import { describe, expect, it } from "vitest";
import type { FineRecord } from "../../../src/types.js";
import { describeFineAmount } from "../../../src/utils/fineAmountLabel.js";
import corrections from "../../corrections/data/verifiedAmountCorrections.json" with { type: "json" };
import { outcomeNotes, planNotes } from "../../corrections/recordReadOutcomes.js";

describe("cases read from a regulator's own page", () => {
  it("gives every one a label that says something", () => {
    // Some notes explain a sum instead ("fines on 3 parties, added together"); the site shows the sum.
    const fined = new Set(corrections.corrections.filter(({ newAmount }) => newAmount !== null).map(({ id }) => id));
    const vague = outcomeNotes.filter(({ id, note }) => !fined.has(id) &&
      ["Non-monetary", "Fine details unavailable"].includes(describeFineAmount({ amount: 0, monetary_penalty_status: "unknown", summary: note } as FineRecord).value));
    expect(vague).toEqual([]);
    expect(new Set(outcomeNotes.map(({ id }) => id)).size).toBe(outcomeNotes.length);
  });

  it("adds its sentence once, and puts a newer one in its place", () => {
    const notes = [{ id: "a", regulator: "SEC", party: "A", note: "Complaint only: nothing has been decided." }];
    const [change] = planNotes(notes, [{ id: "a", summary: "SEC charges A. Outcome not stated: x." }]).changes;
    expect(change!.summary).toBe("SEC charges A. Complaint only: nothing has been decided.");
    expect(planNotes(notes, [{ id: "a", summary: change!.summary }]).changes).toEqual([]);
    expect(planNotes(notes, []).missing).toHaveLength(1);
  });
});
