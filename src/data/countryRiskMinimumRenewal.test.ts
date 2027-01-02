import { beforeEach, describe, expect, it, vi } from "vitest";

// A renewal is filed by hand once the decision has been read. None is on file today for a place with a reviewed
// measure, so this test decides what the file says.
const covers = vi.hoisted(() => vi.fn<(iso2: string, programme: object, day: string) => boolean>());
vi.mock("./euSanctionsRenewal.js", async importOriginal => ({
  ...(await importOriginal<typeof import("./euSanctionsRenewal.js")>()), renewalCovers: covers,
}));

import { countryRiskMinimumScoreV4, minimumScoreSentence } from "./countryRiskMinimumScore.js";
import { getApprovedSanctions } from "./sanctionsApprovedData.js";
import { RECORD_MOMENT } from "../test/recordMoment.js";

// Belarus as the record holds it, with the EU end date behind us: what the EU's map shows until it catches up.
const lapsed = (getApprovedSanctions("BY")?.programs ?? []).map(p => p.imposer === "EU" ? { ...p, legalEffectiveTo: "2026-06-30" } : p);
const result = () => {
  const minimumScore = countryRiskMinimumScoreV4("BY", 4.7, lapsed, false, RECORD_MOMENT, null);
  return { minimumScore, sentence: minimumScoreSentence({ score: 7, underlyingScore: 4.7, minimumScore }) };
};

describe("a renewal on file and the note on the minimum rating", () => {
  beforeEach(() => covers.mockReset());

  it("says the end date has passed while no renewal is on file", () => {
    covers.mockReturnValue(false);
    const { minimumScore, sentence } = result();
    expect(minimumScore).toMatchObject({ value: 7, applied: true, endDatePassed: ["EU"] });
    expect(sentence).toContain("The end date in our record for the EU measure has passed.");
  });

  it("says nothing about the date once the renewal is on file, because the page then shows the renewal", () => {
    covers.mockReturnValue(true);
    const { minimumScore, sentence } = result();
    expect(minimumScore).toMatchObject({ value: 7, applied: true });
    expect(minimumScore?.endDatePassed).toBeUndefined();
    expect(sentence).not.toContain("end date");
    // It asks about the programme as the record holds it, on that day: a renewal is matched on these.
    expect(covers).toHaveBeenCalledWith("BY", expect.objectContaining({
      imposer: "EU", legalStatus: "active", relationship: "direct-country-exposure", legalEffectiveTo: "2026-06-30",
      officialGuidanceUrl: expect.stringMatching(/^https:\/\/sanctionsmap\.eu\/api\/v1\/regime\/\d+\?lang=en$/),
    }), RECORD_MOMENT.toISOString().slice(0, 10));
  });

  it("does not ask while the recorded date still covers the day", () => {
    covers.mockReturnValue(false);
    const inDate = lapsed.map(p => p.imposer === "EU" ? { ...p, legalEffectiveTo: "2099-12-31" } : p);
    expect(countryRiskMinimumScoreV4("BY", 4.7, inDate, false, RECORD_MOMENT, null)?.endDatePassed).toBeUndefined();
    expect(covers).not.toHaveBeenCalled();
  });
});
