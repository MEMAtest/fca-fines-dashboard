import { describe, expect, it } from "vitest";
import { endDatesReport, endDatesToCheck } from "./endDates.js";
import { DATES_TO_CHECK, RECORD_MOMENT } from "../../../src/test/recordMoment.js";

const today = new Date("2027-01-03T06:45:00Z");
const programme = (change: Record<string, unknown> = {}) => ({
  imposer: "EU", program: "Measures concerning Ruritania", tier: "sectoral", legalStatus: "active",
  relationship: "direct-country-exposure", legalEffectiveFrom: "2026-01-01", legalEffectiveTo: "2027-01-10",
  officialGuidanceUrl: "https://sanctionsmap.eu/api/v1/regime/999?lang=en", ...change,
});
type Places = NonNullable<Parameters<typeof endDatesToCheck>[1]>;
const place = (iso2: string, ...programs: Array<Record<string, unknown>>) => ({ iso2, programs }) as unknown as Places[number];

describe("end dates in the sanctions record", () => {
  it("lists a date that has passed or passes within a week, soonest first", () => {
    const found = endDatesToCheck(today, [
      place("VE", programme()),
      place("TN", programme({ legalEffectiveTo: "2027-01-31" })),
      place("ZW", programme({ legalEffectiveTo: "2026-12-20" })),
      place("GB", programme({ legalEffectiveTo: null })),
    ]);
    expect(found.map(item => [item.iso2, item.endsOn, item.passed])).toEqual([["ZW", "2026-12-20", true], ["VE", "2027-01-10", false]]);
    expect(found[1]).toMatchObject({ country: "Venezuela", imposer: "EU", programme: "Measures concerning Ruritania" });
    // The day itself is still in date; the next day it has passed.
    expect(endDatesToCheck(new Date("2027-01-10T23:00:00Z"), [place("VE", programme())])[0].passed).toBe(false);
    expect(endDatesToCheck(new Date("2027-01-11T00:00:00Z"), [place("VE", programme())])[0].passed).toBe(true);
    expect(endDatesToCheck(new Date("2027-01-02T23:59:00Z"), [place("VE", programme())])).toEqual([]);
  });

  it("leaves out what is no longer in force, not about the country itself, or already renewed on file", () => {
    const burundi = programme({ legalEffectiveTo: "2026-10-31", officialGuidanceUrl: "https://sanctionsmap.eu/api/v1/regime/7?lang=en" });
    expect(endDatesToCheck(today, [
      place("VE", programme({ legalStatus: "terminated" })),
      place("TN", programme({ relationship: "situation-related" })),
      place("BI", burundi),
    ])).toEqual([]);
    // The renewal on file for Burundi runs to 31 October 2027. After that the old date needs reading again.
    expect(endDatesToCheck(new Date("2027-11-01T06:45:00Z"), [place("BI", burundi)]).map(item => item.passed)).toEqual([true]);
    // It is tied to Burundi's regime and does not cover another place or regime.
    expect(endDatesToCheck(today, [place("VE", burundi)])).toHaveLength(1);
  });

  it("says what to do, and nothing when there is nothing to read", () => {
    expect(endDatesReport(today, [place("GB", programme({ legalEffectiveTo: null }))])).toBeNull();
    const report = endDatesReport(today, [place("VE", programme()), place("ZW", programme({ legalEffectiveTo: "2026-12-20" }))])!;
    expect(report).toContain("## Passed: the page already says so\n\n- **Zimbabwe** (EU): \"Measures concerning Ruritania\" ended on 2026-12-20 in our record.");
    expect(report).toContain("## Passing within a week\n\n- **Venezuela** (EU): \"Measures concerning Ruritania\" ends on 2027-01-10 in our record.");
    expect(report).toContain("src/data/euSanctionsRenewal.ts");
  });

  it("reports as passed only places whose page asks for its dates to be checked", () => {
    for (const item of endDatesToCheck(RECORD_MOMENT)) if (item.passed) expect(DATES_TO_CHECK, item.iso2).toContain(item.iso2);
  });
});
