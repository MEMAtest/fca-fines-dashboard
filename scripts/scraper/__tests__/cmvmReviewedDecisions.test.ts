import { describe, expect, it } from "vitest";
import { assessEntityName } from "../lib/entityName.js";
import { CMVM_REVIEWED_DECISIONS } from "../data/cmvmReviewedDecisions.js";
import { buildCmvmReviewedRecords } from "../scrapeCmvm.js";

describe("approved CMVM register decisions", () => {
  const records = buildCmvmReviewedRecords();

  it("holds ten separate cases with readable names and official decision links", () => {
    expect(records).toHaveLength(10);
    expect(new Set(records.map((r) => r.contentHash)).size).toBe(10);
    expect(new Set(CMVM_REVIEWED_DECISIONS.map((d) => d.proceeding)).size).toBe(10);
    expect(new Set(records.map((r) => r.finalNoticeUrl)).size).toBe(10);
    for (const record of records) {
      expect(assessEntityName(record.firmIndividual).ok).toBe(true);
      expect(record.finalNoticeUrl).toMatch(/^https:\/\/www\.cmvm\.pt\/CKEditorReactive\/(FileDownload|rest\/api\/Download)\?GUID=[\da-f-]{36}$/);
      expect(record.dateIssued >= "2022-06-02" && record.dateIssued <= "2023-10-06").toBe(true);
    }
  });

  it("gives money to the four fines only and never calls a reprimand a fine", () => {
    const fined = records.filter((r) => r.amount !== null);
    expect(fined.map((r) => r.amount).sort((a, b) => a! - b!)).toEqual([5_000, 20_000, 50_000, 100_000]);
    for (const record of records) {
      if (record.amount === null) {
        expect(record.summary).toMatch(/^The CMVM reprimanded /);
        expect(record.summary).not.toMatch(/fined|€/);
      } else {
        expect(record.summary).toContain(`fined ${record.firmIndividual} €${record.amount.toLocaleString("en-GB")} for`);
      }
    }
  });
});
