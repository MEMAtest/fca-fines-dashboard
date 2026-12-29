import { expect, it } from "vitest";
import { buildEuFineContentHash, buildEuFineRecord, type ParsedEnforcementRecord } from "../lib/euFineHelpers.js";
import { currentNoticeAddress, MOVED_NOTICES } from "../lib/movedNotices.js";

it("saves a moved notice under its new address without storing the case twice", () => {
  const [old, now] = Object.entries(MOVED_NOTICES)[0];
  const parsed = {
    regulator: "OCC", regulatorFullName: "OCC", countryCode: "US", countryName: "United States", firmIndividual: "Tracy B. Adams",
    firmCategory: "Individual", amount: null, currency: "USD", dateIssued: "2000-02-07", breachType: "Prohibition", breachCategories: [],
    summary: "", finalNoticeUrl: old, sourceUrl: "https://apps.occ.gov/EASearch", rawPayload: {},
  } as unknown as ParsedEnforcementRecord;
  const record = buildEuFineRecord(parsed);
  expect(record.finalNoticeUrl).toBe(now);
  expect(record.sourceUrl).toBe("https://apps.occ.gov/EASearch");
  expect(record.contentHash).toBe(buildEuFineContentHash(parsed));
});

it("never points a notice at another old address", () => {
  for (const url of Object.values(MOVED_NOTICES)) expect(currentNoticeAddress(url)).toBe(url);
  expect(currentNoticeAddress(null)).toBeNull();
});
