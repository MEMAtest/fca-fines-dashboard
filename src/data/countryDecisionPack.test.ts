import { describe, expect, it } from "vitest";
import {
  buildCountryDecisionPackEvidence, countryDecisionPackSections, EMPTY_COUNTRY_DECISION,
  freezeCountryDecisionPack, validateCountryDecisionDraft, type CountryDecisionDraft,
} from "./countryDecisionPack.js";
import { computeCountryRiskCurrent } from "./countryRiskMethodology.js";
import { countryRiskSourceStatus } from "./countryRiskSources.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "./sanctionsApprovedData.js";
import { renewalOpen } from "../test/euRenewals.js";
import { RECORD_MOMENT } from "../test/recordMoment.js";

const asOf = new Date("2026-11-28T12:00:00Z");
const hold: CountryDecisionDraft = {
  ...EMPTY_COUNTRY_DECISION,
  reference: "DP-001",
  exposure: "UK payments to UAE incorporated businesses",
  rationale: "Hold pending independent review of payment routing.",
  reviewer: "UK MLRO",
  reviewBy: "2026-12-10",
};

describe("country decision pack evidence", () => {
  it("references the published result without substituting the firm's outcome for it", () => {
    const expected = computeCountryRiskCurrent("AE", { asOf });
    const record = freezeCountryDecisionPack("AE", hold, asOf);
    expect(record.evidence.baseline.rating).toContain(expected.score!.toFixed(1));
    expect(record.evidence.baseline.version).toBe(expected.methodologyVersion);
    expect(record.decision.outcome).toBe("Hold for further review");
    expect(computeCountryRiskCurrent("AE", { asOf })).toEqual(expected);
  });

  it("preserves effective and retrieval dates, hashes and legal validation caveats", () => {
    const evidence = buildCountryDecisionPackEvidence("AE", asOf);
    const fatf = countryRiskSourceStatus("fatf-lists", asOf);
    expect(evidence.sources.find((source) => source.id === fatf.id)).toMatchObject({
      effectiveAt: fatf.effectiveAt, retrievedAt: fatf.retrievedAt, sha256: fatf.sha256, sourceUrl: fatf.sourceUrl,
    });
    expect(evidence.catalogues).toHaveLength(4);
    expect(evidence.catalogues.map((source) => source.sha256)).toEqual(SANCTIONS_APPROVED_SNAPSHOT.sources.map((row) => row.rawSha256));
    expect(evidence.sanctionsReview).toContain("No independent legal validation recorded");
  });

  it("never treats an expired capture as clearance or quietly drops its retained legal references", () => {
    // Long after any record here was made, whenever it was last refreshed.
    const later = new Date(RECORD_MOMENT.getTime() + 730 * 86_400_000);
    const evidence = buildCountryDecisionPackEvidence("IR", later);
    expect(evidence.fatfTreatment).toMatch(/Retained evidence only.*countermeasures/);
    expect(evidence.sanctionsTreatment).toContain("Do not infer the absence");
    expect(evidence.needsExternalCheck).toBe(true);
    expect(evidence.programmes.length).toBeGreaterThan(0);
    expect(evidence.programmes.every((row) => row.url.startsWith("https://"))).toBe(true);
    expect(buildCountryDecisionPackEvidence("AE", later).sanctionsTreatment).toContain("Do not infer the absence");
  });

  it("pins the original dates and fields used by both renderers and the JSON export", () => {
    const draft = { ...hold, controls: ["ownership"] as CountryDecisionDraft["controls"] };
    const pack = freezeCountryDecisionPack("AE", draft, asOf);
    draft.rationale = "A later edit must not alter the record";
    draft.controls.push("screening");
    const asJson = JSON.parse(JSON.stringify(pack));
    const sections = countryDecisionPackSections(asJson.evidence, asJson);
    expect(asJson.recordedAt).toBe(asOf.toISOString());
    expect(asJson.decision.rationale).toBe(hold.rationale);
    expect(asJson.decision.controls).toEqual(["Verify counterparty ownership and control"]);
    const sources = sections.find((section) => section.title === "Source dates and limitations")!;
    expect(sources.rows.find((row) => row.label === "FATF monitored jurisdictions")?.text)
      .toContain(`Evidence effective: ${countryRiskSourceStatus("fatf-lists", asOf).effectiveAt}`);
  });

  // Applies for as long as the record gives DR Congo's old end date; the EU's map shows a renewal in its own time.
  it.runIf(renewalOpen("CD"))("adds the decision to the pack without replacing the retained snapshot or clearing a transaction", () => {
    const evidence = buildCountryDecisionPackEvidence("CD", RECORD_MOMENT);
    expect(evidence.needsExternalCheck).toBe(true);
    const renewal = evidence.recommendedChecks.euRenewal!;
    // The record's own end date stays: 12 December, which the record of 27 December held as the 11th.
    expect(evidence.programmes.find(p => p.imposer === "EU")?.effectiveTo).toBe(renewal.recordedTo);
    expect(renewal.recordedTo).toMatch(/^2026-12-1[12]$/);
    expect(renewal.appliesUntil).toBe("2027-12-12");
    const rows = countryDecisionPackSections(evidence).flatMap(s => s.rows);
    expect(rows.find(r => r.url === renewal.sourceUrl)?.text).toMatch(/12 Dec 2027.*Article 3\(2\).*screen named parties/);
    expect(JSON.stringify(rows)).not.toMatch(/(checked|accessed|retriev(al|ed))[^".]{0,12}\d/i);
  });

  it("never prints our own check, access or retrieval dates", () => {
    const text = JSON.stringify(countryDecisionPackSections(buildCountryDecisionPackEvidence("RU", asOf)));
    expect(text).not.toMatch(/(checked|accessed|retriev(al|ed))[^".]{0,12}\d/i);
  });
});

describe("firm-entered decision records", () => {
  it("refuses to freeze an incomplete record or use a past/impossible date", () => {
    expect(() => freezeCountryDecisionPack("AE", EMPTY_COUNTRY_DECISION, asOf)).toThrow(/exposure/i);
    for (const reviewBy of ["2026-11-27", "2026-11-31", "tomorrow"]) {
      expect(validateCountryDecisionDraft({ ...hold, reviewBy }, asOf)).toContain("Enter a valid review date on or after today (UTC).");
    }
  });

  it("requires policy, a control and external verification reference before recording proceed", () => {
    const draft = { ...hold, decision: "proceed" as const };
    expect(validateCountryDecisionDraft(draft, asOf)).toHaveLength(3);
    const record = freezeCountryDecisionPack("AE", {
      ...draft, controls: ["routing"], policy: "Financial Crime Policy 4.2", reviewReference: "Internal file C-014",
    }, asOf);
    expect(record.notice).toContain("has not authenticated the reviewer");
    expect(record.decision.outcome).toBe("Proceed with documented controls");
  });
});
