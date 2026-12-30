import { describe, expect, it } from "vitest";
import { buildUKEnforcementRecords } from "../scrapeUkEnforcement.js";
import { fineReason, recentSraPages, SRA_FINES, sraDecisions, sraFineAmount, sraRecords, withoutRepeats } from "../lib/sraFines.js";

const page = (name: string, kind: string, ...panels: Array<[outcome: string, date: string, text: string]>) => `<article><h1>${name}<br /><small>1 High Street<br /><span>${kind}</span></small><br /><small>12345</small></h1>
${panels.map(([outcome, date, text]) => `<div class="panel-decision-history"><div class="panel-body"><p>Outcome: ${outcome}</p> <p>Outcome date: ${date}</p><p>${text}</p></div></div>`).join("")}</article>`;

describe("SRA fines", () => {
  it.each([
    ["The firm was directed to pay a financial penalty of £9,993.40 and ordered to pay costs of £1,350.", 9993.4],
    ["to pay a financial penalty in the sum of £4,602 under Rule 3.1(b); to pay the costs of the investigation of £600. This results in a basic penalty of £5,114.", 4602],
    ["Example Ltd was directed to pay a fixed financial pentalty of £750 and costs of £150.", 750],
    ["Roche will pay a financial penalty in the amount of £4,698. The adjusted penalty is therefore £4,698.", 4698],
    ["The firm was directed to pay a fixed financial penalty of £1,500. It did not comply after the SRA directed it to pay a fixed financial penalty of £750.", 1500],
  ])("reads the fine the decision orders: %s", (text, amount) => {
    expect(sraFineAmount(text)).toBe(amount);
  });

  it.each([
    "we directed the firm to pay a fixed penalty of £750. We made a further decision to issue a Fixed Fee Penalty of £1,500.",
    "a financial penalty equivalent to 2.8% of its annual domestic turnover (£1,104) and costs of £1,350",
  ])("leaves it to a person when the page is not certain: %s", (text) => {
    expect(sraFineAmount(text)).toBeNull();
  });

  it("keeps firms and leaves out people", () => {
    const fine: [string, string, string] = ["Fine", "3 June 2026", "The firm was directed to pay a financial penalty of £800."];
    expect(sraDecisions(page("Hansells (Old Name)", "Licenced body", fine, ["Intervention", "4 June 2026", "Closed."]), "12345")).toMatchObject([{ firm: "Hansells", date: "2026-06-03", amount: 800 }]);
    expect(sraDecisions(page("Smith, Jane", "Solicitor", fine), "1")).toEqual([]);
    expect(sraDecisions(page("J Smith", "Recognised sole practitioner", fine), "1")).toEqual([]);
    expect(sraDecisions(page("Jane Smith Solicitor", "Recognised sole practitioner", fine), "1")).toEqual([]);
    expect(sraDecisions(page("Smith Solicitors", "Recognised sole practitioner", fine), "1")).toHaveLength(1);
    expect(sraDecisions(page("Example LLP", "Recognised body", ["Regulatory settlement agreement", "3 June 2026", "The firm is rebuked."]), "1")).toEqual([]);
  });

  it("gives the reason from the summary, not the background", () => {
    expect(fineReason("Short summary of decision We fined the firm for allowing its client account to be used as a banking facility. Facts of the misconduct It also had a money laundering policy.")).toBe("banking");
    expect(fineReason("Firms must have in place a compliance officer for legal practice (COLP).")).toBe("officers");
    expect(fineReason("Firms must at all times have in place a Money Laundering Compliance Officer (MLCO).")).toBe("amlOfficer");
    expect(fineReason("Breaches of the money laundering rules were found. The firm's compliance officer for legal practice has since been replaced.")).toBe("laundering");
  });

  it("reads which of the latest decisions could be a fine", () => {
    const item = (id: number, kind: string) => `<a class="list-group-item" href="/consumers/solicitor-check/${id}/"><span>X</span><p class="summary">${kind}</p></a>`;
    expect(recentSraPages(item(1, "Fine") + item(2, "Intervention") + item(3, "Regulatory Settlement Agreement") + item(3, "Fine"))).toEqual(["1", "3"]);
    expect(() => recentSraPages("<p>Moved</p>")).toThrow(/layout/);
  });

  it("counts a fine published under two SRA numbers once", () => {
    const fine = SRA_FINES[0]!;
    expect(withoutRepeats([fine, { ...fine, id: "999999" }, { ...fine, date: "2020-01-01" }])).toHaveLength(2);
    expect(withoutRepeats(SRA_FINES)).toHaveLength(SRA_FINES.length);
  });

  it("keeps the full amount when a firm is fined twice on one day", () => {
    const [record, ...rest] = sraRecords(SRA_FINES.filter((fine) => fine.id === "835550" && fine.date === "2025-05-23"));
    expect(rest).toEqual([]);
    expect(record).toMatchObject({ firmIndividual: "BGM Law Ltd", amount: 3000, breachCategories: expect.arrayContaining(["AML", "GOVERNANCE", "MONETARY_PENALTY"]) });
    expect(record!.summary).toContain("£3,000, in 2 fines on the same day: for not having");
  });

  it("saves every day a firm was fined as its own record", () => {
    const records = sraRecords();
    expect(records.length).toBe(new Set(SRA_FINES.map((fine) => `${fine.id} ${fine.date}`)).size);
    expect(records.reduce((sum, item) => sum + item.amount!, 0)).toBeCloseTo(SRA_FINES.reduce((sum, fine) => sum + fine.amount, 0), 2);
    expect(new Set(buildUKEnforcementRecords(records).map((item) => item.sourceIdentityKey)).size).toBe(records.length);
    for (const item of records) expect(item).toMatchObject({ regulator: "SRA", firmCategory: "Legal services", breachCategories: expect.arrayContaining(["MONETARY_PENALTY"]) });
  });
});
