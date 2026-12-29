import { describe, expect, it } from "vitest";
import { parseFinraMonthlyReport } from "../lib/finraMonthly.js";
import { findingSubject, keepNewCases, reportCases } from "../lib/finraReportCases.js";

const report = { month: "2026-12", url: "https://www.finra.org/sites/default/files/2026-12/report.pdf" };
const text = `Firms Fined
Example Securities, Inc. (CRD #5397, Syosset, New York)
October 5, 2026 – An AWC was issued in which the firm was censured and fined $15,000. Without admitting or denying the findings, the firm consented to the sanctions and to the entry of findings that it failed to establish and implement a reasonable anti-money laundering program. (FINRA Case #2023077025301)
Individuals Suspended
Jane Quinn Roe (CRD #1234567, Omaha, Nebraska)
October 7, 2026 – An AWC was issued in which Roe was suspended from association with any FINRA member in all capacities for one month. Without admitting or denying the findings, Roe consented to the sanction. (FINRA Case #2024077025302)
`;
const records = () => reportCases(report, parseFinraMonthlyReport(text));

describe("new FINRA cases from a monthly report", () => {
  it("makes one row for each final action, in our own words", () => {
    const [firm, person] = records();
    expect(firm).toMatchObject({ regulator: "FINRA", firmIndividual: "Example Securities, Inc.", amount: 15_000, currency: "USD", dateIssued: "2026-10-05", finalNoticeUrl: `${report.url}#2023077025301` });
    expect(firm!.summary).toBe("FINRA final action of 5 October 2026 against Example Securities, Inc., case 2023077025301. Sanctions: censure and fine. Example Securities, Inc. was fined USD 15,000, as stated in the monthly disciplinary report for December 2026.");
    expect(firm!.breachCategories).toContain("AML");
    expect(person).toMatchObject({ firmIndividual: "Jane Quinn Roe", amount: null });
    expect(person!.summary).toContain("Sanctions: suspension.");
  });

  it("leaves out complaints, cases on appeal and names not read cleanly", () => {
    const [entry] = parseFinraMonthlyReport(text);
    expect(reportCases(report, [
      { ...entry!, reason: "complaint, no decision" }, { ...entry!, reason: "on appeal or under review" },
      { ...entry!, party: "A LLC (Funding Portal) and B" }, { ...entry!, date: null },
    ])).toEqual([]);
  });

  it("does not give what FINRA was looking into as the subject of a refusal to answer", () => {
    expect(findingSubject("consented to the entry of findings that he refused to provide documents requested by FINRA in connection with its investigation into fraud and money laundering.", "X")).toBeNull();
    expect(findingSubject("The findings stated that she falsified customer signatures on forms. The firm later reviewed its anti-money laundering program.", "X")).not.toBe("AML");
  });

  it("skips a case the register already gave, and keeps updating one first saved from a report", () => {
    const fresh = records();
    expect(keepNewCases(fresh, [
      { caseNumber: "2023077025301", party: "EXAMPLE SECURITIES INC", contentHash: "from the register" },
      { caseNumber: "2024077025302", party: "Jane Quinn Roe", contentHash: fresh[1]!.contentHash },
    ])).toBe(1);
    expect(fresh.map((record) => record.firmIndividual)).toEqual(["Jane Quinn Roe"]);
  });
});
