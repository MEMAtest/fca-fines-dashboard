import { describe, expect, it } from "vitest";
import { newPsrFines, newTprFines, newTprReleases, PSR_CASES, psrRecords, TPR_CASES, tprPenaltyRows, tprRecords } from "../lib/reviewedUkCases.js";
import { buildUKEnforcementRecords } from "../scrapeUkEnforcement.js";

const row = (name: string, amount: string) => `<tr><th scope="row">${name}</th><td>Leeds</td><td>${amount}</td></tr>`;
const table = (...rows: string[]) => `<table><tr><th>Employer name</th><th>District</th><th>Paid</th></tr>${rows.join("")}</table>`;

describe("reviewed UK fine lists", () => {
  it.each([["PSR", psrRecords()], ["TPR", tprRecords()]] as const)("gives every %s fine its own record", (code, records) => {
    const built = buildUKEnforcementRecords(records);
    expect(new Set(built.map((item) => item.sourceIdentityKey)).size).toBe(records.length);
    for (const item of records) {
      expect(item.regulator).toBe(code);
      expect(item.amount).toBeGreaterThan(0);
      expect(item.breachCategories).toContain("MONETARY_PENALTY");
      expect(item.dateIssued).toMatch(/^20\d\d-\d\d-\d\d$/);
    }
  });

  it("splits the prepaid card cartel into each company's own fine", () => {
    const cartel = PSR_CASES.filter((item) => item.kind === "competition");
    expect(cartel).toHaveLength(5);
    expect(cartel.reduce((sum, item) => sum + item.amount, 0)).toBe(33_261_352);
  });

  it("counts the Tavistock fine once and leaves out people trading in their own name", () => {
    expect(TPR_CASES.filter((item) => item.party.startsWith("Tavistock"))).toHaveLength(1);
    expect(TPR_CASES.some((item) => /^(?:mr|mrs|ms)\b/i.test(item.party))).toBe(false);
  });

  it("reads a table whose first cell is a row heading", () => {
    expect(tprPenaltyRows(table(row("Example Ltd", "£24,669.75")))).toEqual([{ name: "Example Ltd", amount: 24669.75 }]);
  });

  it("reports only fines that are not on the list", () => {
    const known = TPR_CASES.find((item) => item.listed)!;
    expect(newTprFines([table(row(known.listed!, `£${known.amount}`), row("MR B & MRS N SMITH", "£14,000"), row("New Employer Ltd", "£15,000"))])).toEqual(["New Employer Ltd, £15,000"]);
    // The same name and amount a second time could be a new fine.
    expect(newTprFines([table(row(known.listed!, `£${known.amount}`)), table(row(known.listed!, `£${known.amount}`))])).toHaveLength(1);
    expect(newPsrFines(`<a href="${PSR_CASES[0].url}">PSR fines a bank</a><a href="/news/new/">PSR fines Another Bank £1m</a>`)).toEqual(["PSR fines Another Bank £1m (https://www.psr.org.uk/news/new/)"]);
    expect(newTprReleases(`<a href="/en/media-hub/press-releases/2027-press-releases/x">Trustee fined £1m</a><a href="${TPR_CASES[TPR_CASES.length - 1].url}">Trustee handed penalties</a>`)).toHaveLength(1);
  });

  it("fails loudly when a page no longer holds what it reads", () => {
    expect(() => newTprFines(["<p>Moved</p>"])).toThrow(/layout/);
    expect(() => newPsrFines("<p>Moved</p>")).toThrow(/layout/);
  });
});
