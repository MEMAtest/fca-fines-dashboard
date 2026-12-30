import { describe, expect, it } from "vitest";
import type { FineRecord } from "../../../src/types.js";
import { describeFineAmount } from "../../../src/utils/fineAmountLabel.js";
import corrections from "../../corrections/data/verifiedAmountCorrections.json" with { type: "json" };
import { outcomeNotes, planNotes } from "../lib/outcomeNotes.js";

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

  it("puts an outcome back when the regulator's text changes, unless the case has moved on", () => {
    const notes = [
      { id: "a", regulator: "FRC", party: "A", note: "Outcome in the regulator's record: cleared (investigation closed without further action)." },
      { id: "b", regulator: "FRC", party: "B", note: "Outcome in the regulator's record: investigation opened (investigation opened, no outcome on this page)." },
      { id: "c", regulator: "FRC", party: "C", note: "Outcome in the regulator's record: investigation opened (investigation opened, no outcome on this page)." },
    ];
    const { changes } = planNotes(notes, [
      { id: "a", summary: "A - Tesco plc - Audit - Past" }, { id: "b", summary: "B - WH Smith plc - Audit - Current" }, { id: "c", summary: "C - Globo plc - Audit - Past" },
    ]);
    expect(changes.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(changes[0]!.summary).toBe(`A - Tesco plc - Audit - Past ${notes[0]!.note}`);
  });
});
