import { it, expect } from "vitest";
import snapshot from "../../src/data/countryEvidenceSnapshot.json" with { type: "json" };
import { compareEvidence } from "./evidenceDiff.js";
import { euTable, fincen } from "./compileEvidence.js";
import { buildCountryChanges } from "../../src/data/countryChanges.js";
it("does not turn page chrome or re-fetch dates into country changes", () => {
  const next = structuredClone(snapshot);
  next.meta.eu.at = "2027-01-01T00:00:00.000Z";
  next.meta.eu.hash = "different";
  expect(compareEvidence(snapshot, next)).toEqual({ reviewRequired: false, sources: [], changes: [] });
});
it("reports removals and new measures without deciding the score or legal outcome", () => {
  const next = structuredClone(snapshot);
  Reflect.deleteProperty(next.eu, "CI");
  Object.assign(next.eu, { IQ: "2027-01-15" });
  const diff = compareEvidence(snapshot, next);
  expect(diff.reviewRequired).toBe(true);
  expect(diff.changes).toMatchObject([
    { iso: "CI", prior: "2025-08-05", next: null },
    { iso: "IQ", prior: null, next: "2027-01-15", scoreChangedByMonitor: false },
  ]);
});
it("stops on challenges and empty sources instead of publishing mass removals", () => {
  expect(() => euTable("<table></table>")).toThrow();
  expect(() => fincen("Forbidden")).toThrow();
});
it("flags a change even when only an institutional FinCEN notice changes", () => {
  const next = structuredClone(snapshot);
  next.meta.fin.fingerprint = "new";
  expect(compareEvidence(snapshot, next)).toEqual({ reviewRequired: true, sources: ["fin"], changes: [] });
});
it("has exactly eight EU announcements, not legal commencement or score events", () => {
  const events = buildCountryChanges().filter((e) => e.kind === "eu-aml");
  expect(events).toHaveLength(8);
  expect(events.filter((e) => e.title.includes("addition"))).toHaveLength(3);
  expect(events.every((e) => e.date === "2026-12-07" && e.detail.includes("No automatic score change"))).toBe(
    true,
  );
});
