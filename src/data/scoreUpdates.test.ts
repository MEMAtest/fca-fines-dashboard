import { describe, expect, it } from "vitest";
import { buildScoreUpdates, lastFinishedUpdate, scoreUpdateSummary } from "./scoreUpdates.js";
import { movedParts, movedPartsSentence } from "./scoreCauses.js";
import { snapshotCauses } from "../../scripts/snapshot-scores.js";
import { countrySnapshot, explainChanges, snapshotChanges } from "./countryWatchSnapshot.js";
import { getCountryByIso2 } from "./countries.js";

const v = "4.3.0" as const;
const snaps = [
  { date: "2027-01-25", methodologyVersion: v, scores: { GB: 2, FR: 3, PA: 5 } },
  { date: "2027-02-01", methodologyVersion: v, scores: { GB: 2.2, FR: 3, PA: 5 }, causes: { GB: ["governance" as const] } },
  { date: "2027-02-22", methodologyVersion: v, scores: { GB: 2.2, FR: 2.9, PA: 5 } },
  { date: "2027-03-01", methodologyVersion: v, scores: { GB: 2.2, FR: 2.9, PA: 5 } },
];

describe("monthly score update", () => {
  it("keeps the recorded band for provisional results and never mixes 4.1 with 4.2", () => {
    const reports = buildScoreUpdates([
      { date: "2026-12-30", methodologyVersion: "4.1.0", scores: { GG: 3, DE: 4 } },
      { date: "2027-01-01", methodologyVersion: v, scores: { GG: 3.5, DE: 3.7 }, bands: { GG: "moderate", DE: "low" } },
      { date: "2027-01-10", methodologyVersion: v, scores: { GG: 3.6, DE: 3.8 }, bands: { GG: "moderate", DE: "moderate" } },
    ], []);
    expect(reports[0].from).toBe("2027-01-01");
    expect(reports[0].moves).toEqual(expect.arrayContaining([
      expect.objectContaining({ iso2: "GG", bandBefore: "moderate", bandAfter: "moderate" }),
      expect.objectContaining({ iso2: "DE", bandBefore: "low", bandAfter: "moderate" }),
    ]));
  });
  it("compares the last record of the month with the last one before it, so nothing falls between months", () => {
    const [march, february] = buildScoreUpdates(snaps, []);
    expect([february.from, february.to]).toEqual(["2027-01-25", "2027-02-22"]);
    expect(february.moves.map((move) => [move.iso2, move.before, move.after])).toEqual([["GB", 2, 2.2], ["FR", 3, 2.9]]);
    expect([march.from, march.to, march.moves.length]).toEqual(["2027-02-22", "2027-03-01", 0]);
    expect(scoreUpdateSummary(march)).toBe("None of the 3 country scores moved.");
  });
  it("gives the recorded reason, and admits when there is none", () => {
    const [, february] = buildScoreUpdates(snaps, []);
    expect(february.moves[0].reason).toBe("New World Bank governance figures.");
    expect(february.moves[1].reason).toBe("We did not record which part of the score moved.");
  });
  it("never treats a month still running as finished", () => {
    const updates = buildScoreUpdates(snaps, []);
    expect(lastFinishedUpdate("2027-03-31", updates)?.slug).toBe("february-2027");
    expect(lastFinishedUpdate("2027-04-01", updates)?.slug).toBe("march-2027");
  });
  it("keeps our own rule change apart from country moves in December 2026", () => {
    const history = buildScoreUpdates();
    const [december] = history.filter(update => update.month === "2026-12");
    expect(history.filter(update => update.slug === "december-2026")).toHaveLength(1);
    expect(history.find(update => update.slug === "november-2026")).toMatchObject({ from: "2026-11-02", to: "2026-11-30" });
    expect(december).toMatchObject({ from: "2026-11-30", to: "2026-12-28", scored: 214 });
    expect(december.moves.filter((move) => move.ourChange).map((move) => move.iso2).sort()).toEqual(["MC", "RU"]);
    expect(scoreUpdateSummary(december)).toContain("2 rose, 4 fell and 2 moved because we changed our method");
  });
  it("preserves December and compares January only to the new baseline, not to the old rating or its causes", () => {
    const old = [
      { date: "2026-11-30", methodologyVersion: "3.1.0", scores: { RU: 4.6, CU: 4.6 } },
      { date: "2026-12-28", methodologyVersion: "3.2.0", scores: { RU: 7, CU: 4.6 } },
    ];
    const baseline = { date: "2026-12-29", methodologyVersion: v, scores: { RU: 7, CU: 5 }, causes: { CU: ["governance" as const] } };
    const changes = { date: "2027-01-04", methodologyVersion: v, scores: { RU: 7, CU: 5.2 }, causes: { CU: ["safeguards" as const] } };
    expect(buildScoreUpdates([...old, baseline], [])).toEqual(buildScoreUpdates(old, []));
    const reports = buildScoreUpdates([changes, ...old, baseline], []);
    expect(reports.map(update => update.slug)).toEqual(["january-2027", "december-2026"]);
    expect(reports[0]).toMatchObject({ from: "2026-12-29", to: "2027-01-04" });
    expect(reports[0].moves).toMatchObject([{ iso2: "CU", before: 5, after: 5.2, delta: 0.2, ourChange: false }]);
    expect(reports[0].moves[0].reason).not.toContain("governance");
    expect(lastFinishedUpdate("2027-01-05", reports)).toEqual(reports[1]);
    expect(buildScoreUpdates([...old, baseline, { ...changes, date: "2026-12-31" }], [])).toEqual(buildScoreUpdates(old, []));
  });
  it("never builds a monthly move from two incompatible snapshots or an unknown version", () => {
    expect(buildScoreUpdates([
      { date: "2026-12-28", methodologyVersion: "3.2.0", scores: { NG: 7 } },
      { date: "2026-12-29", methodologyVersion: v, scores: { NG: 6.7 } },
      { date: "2027-01-04", scores: { NG: 8 } },
      { date: "2027-01-11", methodologyVersion: "3.2.0", scores: { NG: 9 } },
    ], [])).toEqual([]);
  });
  it("has a recorded reason for every published move", () => {
    for (const update of buildScoreUpdates()) for (const move of update.moves) expect(move.reason, `${update.title} ${move.name}`).not.toContain("did not record");
  });
});

describe("why a score moved", () => {
  it("names only the parts that moved", () => {
    expect(movedParts([5, 3, null, 4, null], [6, 3, null, 4, null])).toEqual(["effectiveness"]);
    expect(movedPartsSentence(["governance", "effectiveness", "safeguards"])).toBe("New FATF ratings of its laws and of how well its controls work, and new World Bank governance figures.");
    expect(movedPartsSentence([])).toBe("");
  });
  it("records no cause when the parts on file are from another date", () => {
    const parts = { GB: [1, 1, null, 2, null] };
    const now = { GB: [1, 1, null, 3, null] };
    expect(snapshotCauses(snaps[0], { date: "2027-01-25", parts }, { GB: 2.2 }, now)).toEqual({ GB: ["governance"] });
    expect(snapshotCauses(snaps[0], { date: "2027-01-18", parts }, { GB: 2.2 }, now)).toEqual({});
  });
});

describe("the reason in a watch email", () => {
  const today = countrySnapshot(getCountryByIso2("LB")!);
  const explain = (before: typeof today, now = new Date("2026-12-29T00:00:00Z")) => explainChanges(snapshotChanges("Lebanon", before, today, "LB"), "LB", before, today, now);

  it("says which part of the score moved", () => {
    const parts = [...today.parts!]; parts[3] = 1;
    expect(explain({ ...today, score: today.score! - 1, parts })[0].why).toBe("New World Bank governance figures.");
  });
  it("names who changed their sanctions", () => {
    const [change] = explain({ ...today, sanctions: "something else", sanctionsKey: `${today.sanctionsKey},UN:x`.replace(/^,/, "") });
    expect(change.why).toContain("the UN");
  });
  it("gives no reason rather than an old one", () => {
    expect(explain({ ...today, fatf: "Not currently listed" })[0].why).toBeUndefined();
  });
  it("treats a baseline saved before a field existed as a gap, not a change", () => {
    const { euHighRisk: _a, parts: _b, ...old } = today;
    expect(explain(old as typeof today)).toEqual([]);
    expect(explain({ ...today, euHighRisk: "Not on the EU high-risk list" })[0]).toMatchObject({ topic: "eu-high-risk", why: "The listing took effect on 5 August 2025." });
  });
});
