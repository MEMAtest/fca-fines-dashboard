import { expect, it } from "vitest";
import { askQuery } from "./ask.js";
import { NameIndex } from "../../src/data/askNames.js";
import { FINE_BY_SOURCE_SQL, ON_OFFICER_SQL, PARTY_SQL, REPEATED_NOTICE_SQL } from "./askFineSource.js";

it("counts an amount as a fine only where the source or the notice says it is one", () => {
  for (const code of ["SPK", "ECB", "CBI", "TWFSC", "CBUAE", "ACPR", "CNBCZ", "CNMV", "FSMA", "SEBI"]) expect(FINE_BY_SOURCE_SQL).toContain(`'${code}'`);
  // Ontario lists unpaid debts, and SEC amounts can be repaid profit.
  for (const code of ["OSC", "SEC", "FSCA", "CYSEC", "FMANZ"]) expect(FINE_BY_SOURCE_SQL).not.toContain(`'${code}'`);
  expect(FINE_BY_SOURCE_SQL).toContain("requires_amount_review IS NOT TRUE");
});

it("never counts a threat, an offer or an appeal as a fine", () => {
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='CMVM' THEN .*the cmvm fined/);
  // BaFin can threaten a payment; Denmark's notices are offers until accepted; Finland repeats a fine when an appeal is heard.
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='BaFin' THEN .*ordnungsgeld/);
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FTDK' THEN .*accepteret/);
  expect(FINE_BY_SOURCE_SQL).toMatch(/regulator='FINFSA' THEN .*breach_type !~\* 'appeal'/);
});

it("holds back only a second copy of the same notice, and keeps every other regulator", () => {
  expect(REPEATED_NOTICE_SQL).toContain("ELSE false END) IS NOT TRUE");
  expect(REPEATED_NOTICE_SQL.match(/WHEN regulator='(\w+)'/g)).toHaveLength(3);
  // Two fines on one day have pages ending _1 and _2, so only the English page of the first is a copy.
  expect(REPEATED_NOTICE_SQL).toContain("(_en|_1)?");
});

it("does not say a company was fined when its responsible person was", () => {
  const names = new NameIndex([{ raw: "example corp", name: "Example Corp", n: 2 }]);
  const query = (ask: string, askKind: string) => askQuery({ ask, askKind, askYear: "", askScope: "company" }, names)!.text;
  expect(query('"Example Corp" fines', "fines")).toContain(`NOT coalesce(${ON_OFFICER_SQL},false)`);
  // Lists and other questions keep the record, under the right name.
  for (const text of [query('"Example Corp" actions', "actions"), query("TWFSC fines", "fines")]) {
    expect(text).not.toContain("NOT coalesce(" + ON_OFFICER_SQL);
    expect(text).toContain(PARTY_SQL);
  }
});

it("knows the other ways Taiwan says a fine was on a person, and leaves joint cases with the company", () => {
  for (const said of ["persons? responsible", "persons?[- ]in[- ]charge", "representative", "and|,) its "]) expect(ON_OFFICER_SQL).toContain(said);
});

it("shows the company, not the headline an old BaFin record was filed under", () => {
  expect(PARTY_SQL).toContain("'^(?:(.{2,}?): BaFin .*|BaFin orders (.{2,}?) to .*|BaFin makes voting rights notification for (.+))$','\\\\1\\\\2\\\\3')".replaceAll("\\\\", "\\"));
});
