import { describe, expect, it } from "vitest";
import { acprSubject, cbiSubject, cnbczSubject, fsmaSubject, noticeCategories } from "../lib/nationalNoticeSubject.js";
import { fillSubjects } from "../lib/fillSubjects.js";

const filler = " The firm agreed to the settlement and paid the penalty in full.".repeat(12);
const cbi = (opening: string) => cbiSubject(opening + filler, "Example Bank plc");

describe("what a national notice was about", () => {
  it("does not take a word in passing for the subject", () => {
    expect(acprSubject("Vu le code des assurances ; le financement du terrorisme ; blanchiment" + filler)).toBeNull();
    expect(cnbczSubject("Česká národní banka rozhodla podle zákona č. 6/1993 Sb., o České národní bance, o pojišťovnictví. Odůvodnění: zákon č. 253/2008 Sb.")).toBeNull();
    expect(fsmaSubject("Vu la loi relative aux intermédiaires d’assurance." + filler)).toBeNull();
  });
  it("reads the subject a notice keeps returning to", () => {
    expect(acprSubject("dispositif de LCB-FT ".repeat(9))).toBe("AML");
    expect(fsmaSubject("de verzekeringstussenpersonen ".repeat(4) + "prospectus")).toBe("INSURANCE");
    expect(fsmaSubject("prospectus ".repeat(3) + "witwas ".repeat(3))).toBeNull();
    expect(cnbczSubject("orgán dohledu podle zákona č. 253/2008 Sb. rozhodla. Odůvodnění: ...")).toBe("AML");
  });
  it.each([
    ["fined Example Bank plc €83,300,000 for regulatory breaches affecting tracker mortgage customers", "CONSUMER_PROTECTION"],
    ["fined for breaches of the Code resulting in overcharging customers", "CONSUMER_PROTECTION"],
    ["fined for regulatory breaches relating to outsourcing", "SYSTEMS_AND_CONTROLS"],
    ["fined for anti-money laundering failures", "AML"],
    ["failed to hold professional indemnity insurance, found by the Consumer Protection Directorate", null],
  ])("Ireland: %s", (opening, subject) => expect(cbi(opening)).toBe(subject));
  it("ignores what an Irish notice says further down", () => {
    expect(cbi("The firm was fined for a breach of its undertaking." + " It has since co-operated with the inquiry.".repeat(30) + " money laundering")).toBeNull();
  });
  it("replaces a wrong stored subject once the notice is read, and keeps it when it was not", async () => {
    const sql = { unsafe: async () => [{ key: "a", categories: ["INSURANCE", "BANKING"] }, { key: "b", categories: ["AML"] }] };
    const rows = [
      { key: "a", ...noticeCategories(null, filler, "SUPERVISORY_SANCTION") },
      { key: "b", ...noticeCategories(null, "", "SUPERVISORY_SANCTION") },
    ];
    await fillSubjects(sql as never, "eu_fines", rows, (row) => row.key, () => ({ regulator: "CNBCZ", firm: "A" }));
    expect(rows.map((row) => row.breachCategories)).toEqual([["SUPERVISORY_SANCTION"], ["SUPERVISORY_SANCTION", "AML"]]);
  });
});
