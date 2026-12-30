import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { EnforcementRecord } from "./articleData.js";
import { briefFaults, getBriefIssues, insertBrief, runBriefAgent } from "./articleBrief.js";

const article = {
  title: "December enforcement", excerpt: "Fines in December.", keywords: [],
  content: "The FCA fined Equifax Limited GBP 781,000. The FSCA fined AYO Technology Solutions Limited ZAR 6,000,000.",
};
const records = [{ id: "1", firm_individual: "Equifax Limited", regulator: "FCA", currency: "GBP", amount: 781_000, amount_verified: true, date_issued: "2026-12-17" }] as unknown as EnforcementRecord[];
const brief = {
  searchTitle: "FCA and FSCA Fines, December 2026: Equifax and AYO",
  sections: { actions: "Equifax and AYO were fined", analysis: "Outside access was the weak point", implications: "What this means for supplier contracts" },
  takeaway: "The FCA fined Equifax Limited GBP 781,000 over a contract that gave an outside firm direct access to its systems.",
  headings: { evidence: "Third-party access led to a fine", why: "Why outside access needs control", consider: "What to check with suppliers" },
  points: ["The FSCA fined AYO Technology Solutions Limited ZAR 6m.", "The FCA relied on Principle 2.", "The breach concerned due skill and care."],
  why: { compliance: "Check supplier access.", management: "Know who can reach your systems.", board: "Ask who approves outside access." },
  consider: ["List every supplier with access.", "Review each contract.", "Test how access is removed.", "Report gaps to the board."],
};

describe("the brief written for a new article", () => {
  it("accepts a sound one, with rounded figures", () => expect(getBriefIssues(brief, article, records)).toEqual([]));

  it("refuses new figures, padding, length and a wrong 'not verified'", () => {
    const issues = getBriefIssues({
      ...brief, takeaway: "The Equifax Limited penalty is not verified. " + "x".repeat(300),
      points: ["A fine of GBP 900,000 followed.", "Firms need robust systems.", "The breach concerned due skill and care."],
    }, article, records).join("\n");
    for (const part of ["the most is 300", "900,000", "robust", "GBP 781,000"]) expect(issues).toContain(part);
  });

  it("refuses a search title Google would cut and a heading that says nothing", () => {
    const issues = getBriefIssues({ ...brief, searchTitle: `${brief.searchTitle} and several other firms`, sections: { ...brief.sections, analysis: "Analysis" } }, article, records).join("\n");
    expect(issues).toContain("the most is 58");
    expect(issues).toContain('The heading "Analysis" says nothing');
  });

  it("goes back to the writer with what was wrong, and stops when it is right", async () => {
    const write = vi.fn().mockResolvedValueOnce({ ...brief, points: ["A fine of GBP 900,000 followed.", ...brief.points.slice(1)] }).mockResolvedValue(brief);
    const check = vi.fn().mockResolvedValueOnce(["The article does not mention a contract"]).mockResolvedValue([]);
    await expect(runBriefAgent(article, records, { write, check })).resolves.toEqual({ brief, issues: [] });
    expect(write).toHaveBeenCalledTimes(3);
    expect(write.mock.calls[1]![2].join()).toContain("900,000");
    expect(write.mock.calls[2]![2]).toEqual(["The article does not mention a contract"]);
  });

  it("keeps only the faults from the checker, not what it found to be right (30 December 2026)", () => {
    expect(briefFaults({ findings: [
      { briefWords: "The FCA fined CB Payments Limited GBP 3,503,546 on 23 July 2024", articleWords: "fined GBP 3,503,546 by the FCA on 23 July 2024", verdict: "matches_article" },
      { briefWords: "", articleWords: "USD 37 million penalty in 2025", verdict: "left_out_of_brief" },
      { briefWords: "fined in 2022", articleWords: "fined on 23 July 2024", verdict: "contradicts_article" },
      { briefWords: "a prison sentence", articleWords: "", verdict: "not_in_article" },
    ] })).toEqual(['The brief says "fined in 2022", but the article says "fined on 23 July 2024".', 'The article does not say "a prison sentence".']);
  });

  it("refuses a search title with one year above cases from several", () => {
    const older = [...records, { ...records[0]!, id: "2", firm_individual: "AYO Technology Solutions Limited", currency: "ZAR", amount: 6_000_000, date_issued: "2020-10-19" }] as EnforcementRecord[];
    const issuesFor = (searchTitle: string) => getBriefIssues({ ...brief, searchTitle }, article, older).join();
    expect(issuesFor("AML fines and licence withdrawals 2026")).toContain("cases are from 2020 to 2026");
    expect(issuesFor("AML fines and licence withdrawals, 2020 to 2026")).toBe("");
    expect(issuesFor("AML fines and licence withdrawals")).toBe("");
    // A record the article never mentions does not count.
    const unused = [...records, { ...records[0]!, id: "3", firm_individual: "Never Mentioned Bank", date_issued: "2019-01-01" }] as EnforcementRecord[];
    expect(getBriefIssues(brief, article, unused)).toEqual([]);
  });

  it("starts from what the head editor asked for", async () => {
    const write = vi.fn().mockResolvedValue(brief);
    await runBriefAgent(article, records, { write, check: async () => [], corrections: ["Name the right year"] });
    expect(write.mock.calls[0]![2]).toEqual(["Name the right year"]);
  });

  it("reports what is still wrong when attempts run out", async () => {
    const result = await runBriefAgent(article, records, { attempts: 2, write: async () => brief, check: async () => ["wrong"] });
    expect(result.issues).toEqual(["wrong"]);
  });

  it("adds one line to the briefs file and changes no other", () => {
    const source = readFileSync("src/data/articleProduct/briefs.json", "utf8");
    const next = insertBrief(source, "a-new-article", brief);
    expect(JSON.parse(next)["a-new-article"]).toEqual(brief);
    const before = source.trimEnd().split("\n").slice(0, -2);
    expect(next.split("\n").slice(0, before.length)).toEqual(before);
    expect(insertBrief(next, "a-new-article", brief)).toBe(next);
  });
});
