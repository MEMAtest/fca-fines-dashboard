import { describe, expect, it } from "vitest";
import { evidenceShortfall, preferRecent, selectEvidenceSample, selectMonthSample, type EnforcementRecord } from "./articleData.js";
import { listTopicCandidates } from "./editorialCalendar.js";

const on = (date: string) => new Date(`${date}T03:00:00Z`);
const slugs = (date: string, live: string[] = []) => listTopicCandidates(undefined, { now: on(date), liveSlugs: new Set(live) }).map((topic) => topic.slug);

describe("choosing a topic", () => {
  it("never offers one that is already live", () => {
    expect(slugs("2026-12-30", ["aml-kyc-enforcement-trends", "sanctions-compliance-enforcement"])).not.toContain("aml-kyc-enforcement-trends");
    expect(slugs("2027-01-01", ["board-guide-aml-controls"])).not.toContain("board-guide-aml-controls");
  });

  it("starts from a different topic each week, so one that keeps failing holds nothing up", () => {
    const first = [slugs("2027-01-06")[0], slugs("2027-01-13")[0], slugs("2027-01-20")[0]];
    expect(new Set(first).size).toBe(3);
  });

  it("offers every unused topic as a fallback", () => {
    expect(slugs("2027-01-06")).toHaveLength(10);
    expect(slugs("2027-01-08")).toHaveLength(8);
  });

  it("names every topic in words that fit a search result", () => {
    for (const date of ["2026-12-28", "2027-01-04", "2027-01-06", "2027-01-08"]) {
      for (const topic of listTopicCandidates(undefined, { now: on(date) })) {
        expect(topic.title.length, topic.title).toBeLessThanOrEqual(60);
        expect(topic.title).not.toMatch(/[{}]/);
      }
    }
  });

  it("covers the whole month before when the month has just begun", () => {
    const roundup = listTopicCandidates(undefined, { now: on("2027-01-04") }).find((topic) => topic.slug.startsWith("regulatory-roundup"))!;
    expect(roundup).toMatchObject({ slug: "regulatory-roundup-december-2026", window: { start: "2026-12-01", end: "2026-12-31" } });
    expect(roundup.title).toContain("December 2026");
    const late = listTopicCandidates(undefined, { now: on("2026-12-28") }).find((topic) => topic.slug.startsWith("regulatory-roundup"))!;
    expect(late.window).toEqual({ start: "2026-12-01", end: "2026-12-28" });
  });

  it("offers the other Monday articles when the roundup is live", () => {
    const left = slugs("2026-12-28", ["regulatory-roundup-december-2026"]);
    expect(left).toHaveLength(2);
    expect(left.every((slug) => slug.includes("2026-w53"))).toBe(true);
  });
});

describe("choosing the evidence", () => {
  const record = (id: number, regulator: string, day: number, gbp: number) => ({
    id: String(id), regulator, firm_individual: `Firm ${id}`, amount_gbp: gbp, amount: gbp, amount_verified: gbp > 0,
    date_issued: `2026-12-${String(day).padStart(2, "0")}`,
  }) as EnforcementRecord;

  it("keeps a month's largest penalty even when it came first, and lets no regulator fill the list", () => {
    const records = [record(1, "FCA", 1, 9_000_000), ...Array.from({ length: 40 }, (_, index) => record(index + 2, "BCB", 20, 1_000 + index)), record(99, "SEC", 2, 0)];
    const sample = selectMonthSample(records, 25);
    expect(sample.filter((item) => item.regulator === "BCB").length).toBeLessThan(16);
    expect(sample[0]!.id).toBe("1");
    expect(sample.slice(0, 5).filter((item) => item.regulator === "BCB")).toHaveLength(4);
    expect(sample.some((item) => item.regulator === "SEC")).toBe(true);
  });

  it("lets no single register crowd out the rest", () => {
    const many = [...Array.from({ length: 40 }, (_, index) => record(index, "FINCEN", 3, 100)), ...["DNB", "FCA", "MAS", "CSSF", "FMAAT", "FISE", "ECB"].map((code, index) => record(100 + index, code, 2, 0))];
    const sample = selectEvidenceSample(many, 30);
    expect(sample.filter((item) => item.regulator === "FINCEN")).toHaveLength(6);
    expect(sample).toHaveLength(13);
    expect(selectEvidenceSample(many.slice(0, 40), 30)).toHaveLength(12);
  });

  it("leaves out cases over ten years old when there are newer ones", () => {
    const old = { ...record(500, "FCA", 1, 1), date_issued: "2011-09-07" };
    const recent = Array.from({ length: 12 }, (_, index) => record(index, "FCA", 1, 1));
    expect(preferRecent([old, ...recent], on("2026-12-30"))).not.toContain(old);
    expect(preferRecent([old, recent[0]!], on("2026-12-30"))).toContain(old);
  });

  it("needs five cases and two regulators", () => {
    const five = (regulator: string) => Array.from({ length: 5 }, () => ({ regulator }));
    expect(evidenceShortfall(five("SEC").slice(1))).toContain("minimum is 5");
    expect(evidenceShortfall(five("SEC"))).toContain("one regulator");
    expect(evidenceShortfall([...five("SEC"), { regulator: "FCA" }])).toBeNull();
  });
});
