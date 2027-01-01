import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSpkRecord,
  buildSpkRecords,
  newSpkDecisions,
  categorizeSpkRecord,
  parseSpkDate,
  type SpkFineRecord,
} from "../scrapeSpk.js";

const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const sample = JSON.parse(
  readFileSync(join(FIXTURE_DIR, "spk-sample.json"), "utf8"),
) as SpkFineRecord[];

describe("SPK scraper", () => {
  it("parses the ISO board-decision datetime to a plain date", () => {
    expect(parseSpkDate("2026-06-24T00:00:00")).toBe("2026-06-24");
    expect(parseSpkDate(null)).toBeNull();
    expect(parseSpkDate("not a date")).toBeNull();
  });

  it("builds a DB-ready record from a live SPK penalty payload", () => {
    const record = buildSpkRecord(sample[0]);

    expect(record).not.toBeNull();
    expect(record).toMatchObject({
      regulator: "SPK",
      countryCode: "TR",
      currency: "TRY",
      dateIssued: "2026-06-24",
      amount: 640442,
    });
    // Turkish source text is preserved verbatim in the firm name.
    expect(record?.firmIndividual).toBe(
      "GİRİŞİM ELEKTRİK SANAYİ TAAHHÜT VE TİCARET ANONİM ŞİRKETİ",
    );
    // TRY is convertible now that the rate table carries it.
    expect(record?.amountGbp).not.toBeNull();
    expect(record?.amountEur).not.toBeNull();
  });

  it("classifies a prospectus/disclosure breach from the Turkish rule text", () => {
    // "İzahname" (prospectus) → DISCLOSURE.
    expect(categorizeSpkRecord(sample[0])).toContain("DISCLOSURE");
  });

  it("gives every distinct penalty a unique content hash (idempotent)", () => {
    const records = buildSpkRecords(sample);
    const hashes = new Set(records.map((record) => record.contentHash));

    // The fixture contains 3 penalties, all distinct penalty ids → 3 hashes.
    expect(records).toHaveLength(3);
    expect(hashes.size).toBe(3);
  });

  it("sorts records newest-first", () => {
    const records = buildSpkRecords(sample);
    const dates = records.map((record) => record.dateIssued);
    expect([...dates].sort((a, b) => b.localeCompare(a))).toEqual(dates);
  });
});

describe("SPK publication identity", () => {
  const prior = sample[0];
  const moved = { ...prior, id: prior.id + 50 };
  it("ignores shifting numeric IDs and keeps already recorded names", () => {
    expect(buildSpkRecord(moved)?.contentHash).toBe(buildSpkRecord(prior)?.contentHash);
    expect(newSpkDecisions(buildSpkRecords([{ ...moved, unvan: "Gİ...EL..." }]), [prior])).toEqual([]);
  });
  it("keeps equal fines against one firm for different conduct, then replays without additions", () => {
    const second = { ...moved, aciklama: "Another breach" };
    const penalties = buildSpkRecords([prior, second]);
    expect(newSpkDecisions(penalties, [])).toHaveLength(2);
    expect(newSpkDecisions(penalties, [second, prior])).toHaveLength(0);
    expect(penalties[0].sourceUrl).toBe("https://idariyaptirimlar.spk.gov.tr/IdariParaCezalari");
  });
  it("holds incomplete, repeated and changed entries", () => {
    expect(() => buildSpkRecord({ ...prior, kurulKararNo: null })).toThrow(/decision number/);
    expect(() => buildSpkRecord({ ...prior, tutar: null })).toThrow(/amount/);
    expect(() => newSpkDecisions(buildSpkRecords([prior, moved]), [])).toThrow(/duplicate/);
    expect(() => newSpkDecisions(buildSpkRecords([{ ...moved, tutar: 1 }]), [prior])).toThrow(/changed/);
  });
});
