import { expect, it } from "vitest";
import { NameIndex } from "./askNames.js";
import { understand } from "./askUnderstanding.js";

const names = new NameIndex(["CASINOS DE JUEGOS DEL PACÍFICO", "University Hospital of Derby and Burton NHS Trust", "Manufacturers & Traders Trust Company", "Barclays Bank Plc", "Pharma Holdings Ltd"]
  .map((name) => ({ raw: name.toLowerCase(), name, n: 1 })));
const ask = (question: string) => {
  const read = understand(question, new URLSearchParams(), names, 2026, 12);
  return { query: new URLSearchParams(read.next).get("q") ?? "", notes: (read.notes ?? []).join(" "), error: read.error };
};

it("reads a type of firm as a type, not as a company", () => {
  expect(ask("have any solicitors been fined").query).toBe("law firms fines");
  expect(ask("fines on estate agents").query).toBe("property firms fines");
  expect(ask("pension providers fined").query).toBe("pension schemes fines");
});
it("still finds companies whose names contain those words", () => {
  for (const name of ["University Hospital of Derby and Burton NHS Trust", "Manufacturers & Traders Trust Company"])
    expect(ask(`has ${name} been fined`).query).toBe(`"${name}" fines`);
});
it("says when a type of firm is not separated, even if a company has the word in its name", () => {
  for (const question of ["fines on casinos", "bookmakers fined by the fca"]) {
    const read = ask(question);
    expect(read.notes).toContain("I can’t pick out that type of firm yet");
    expect(read.query).not.toContain('"');
  }
});
it("says what our records of the smaller UK regulators leave out", () => {
  for (const question of ["law firms fined in the UK", "SRA fines", "fines by the solicitors regulation authority"]) expect(ask(question).notes, question).toContain("not individual solicitors");
  for (const question of ["pension fines", "TPR fines", "who has the pensions regulator fined"]) expect(ask(question).notes, question).toContain("names only some of those it fines");
  expect(ask("pension fines").notes).toContain("“TPR fines”");
  expect(ask("TPR fines").notes).not.toContain("“TPR fines”");
  expect(ask("FRC fines").notes).toContain("after any discount");
  for (const question of ["law firms fined in South Africa", "pension firms fined by the FCA", "fines on accountants", "property fines in Chile", "fines on banks", "insurance fines", "has Barclays been fined", "OFSI fines", "PSR fines"]) expect(ask(question).notes, question).toBe("");
  for (const question of ["have any charities been fined", "tech companies fined in the UK", "tech companies fined in Australia", "have any estate agents been fined"]) expect(ask(question).notes, question).toBe("");
});
it.each([
  ["fines by the financial reporting council", "FRC"], ["audit watchdog fines", "FRC"],
  ["biggest OFSI fine", "OFSI"], ["office of financial sanctions implementation penalties", "OFSI"],
  ["payment systems regulator fines", "PSR"], ["who has the payments regulator fined", "PSR"],
  ["fines by the pensions regulator", "TPR"], ["latest SRA fine", "SRA"], ["has the solicitors regulation authority fined anyone this year", "SRA"],
])("reads %s as %s", (question, code) => {
  expect(ask(question).query).toContain(code);
});
it.each([
  ["Australian audit regulator fines", "Australia"], ["US accounting watchdog fines", "United States"], ["Irish pensions regulator fines", "Ireland"],
  ["the Irish payments regulator fines", "Ireland"], ["fines by the data protection regulator in Spain", "Spain"], ["Polish audit regulator fines", "Poland"],
])("does not answer %s with a UK regulator", (question, place) => {
  expect(ask(question).error).toContain(`We don’t hold records from one in ${place}`);
});
it("still reads the UK's own beside the UK or no place at all", () => {
  for (const question of ["UK audit regulator fines", "audit regulator fines", "British pensions regulator fines"]) expect(ask(question).error, question).toBeUndefined();
});
it("covers the ICO, and says where its records start", () => {
  for (const typed of ["ICO fines", "fines by the information commissioner", "biggest fine by the UK data protection regulator", "GDPR fines in the UK", "ICO fines 2020"]) expect(ask(typed).notes, typed).toContain("Our ICO records start in 2022");
  expect(ask("ICO fines").query).toBe("ICO fines");
  for (const typed of ["ICO fines 2025", "FCA data protection fines", "GDPR fines in Spain", "FCA fines"]) expect(ask(typed).notes, typed).not.toContain("ICO records");
});
it("reads an ICO abroad, or beside coins, as an initial coin offering", () => {
  for (const [typed, query] of [["SEC ICO fines", "SEC"], ["ICO scams in the US", "US"], ["crypto ICO penalties", ""], ["ICO fraud", ""], ["fines for ICOs", ""], ["initial coin offerings fined by the SEC", "SEC"]]) {
    const read = ask(typed);
    expect(read.query, typed).not.toMatch(/\bICO\b/);
    expect(read.query.toLowerCase(), typed).toContain("crypto");
    expect(read.query, typed).toContain(query);
  }
  for (const typed of ["ICO fines", "FCA and ICO fines", "SEC and ICO fines", "ICO fines in the UK", "ICO or FCA fines 2025", "ICO fines on banks"]) expect(ask(typed).query, typed).toMatch(/\bICO\b/);
});
it("uses the word reprimands, and does not say it was left out", () => {
  expect(ask("ICO reprimands 2025").notes).toBe("");
  expect(ask("ICO reprimands").notes).toBe("Our ICO records start in 2022, so its earlier cases are not included.");
});
it("covers the CMA", () => {
  for (const typed of ["CMA fines", "competition and markets authority fines", "fines by the UK competition regulator"]) expect(ask(typed).query, typed).toBe("CMA fines");
  expect(ask("competition regulator fines in Australia").query).not.toContain("CMA");
  expect(ask("CMA fines on estate agents").query).toContain("CMA");
  expect(ask("FCA and CMA fines").query).toMatch(/FCA.*CMA|CMA.*FCA/);
});
it("finds the companies the CMA has fined by the names people type", () => {
  const rows = ["Gold's Gym (UK) Limited", "BT", "Vp plc", "GlaxoSmithKline plc", "The AA (Automobile Association Developments Limited)", "StubHub UK (Ticketbis S.L.)", "Barclays PLC", "Facebook", "Facebook Servicos Online Do Brasil Ltda.", "Meta Platforms, Inc. (Facebook)", "Meta Comercial Ltda"].map((name) => ({ raw: name.toLowerCase(), name, n: 1 }));
  const held = new NameIndex(rows);
  const read = (typed: string) => { const r = understand(typed, new URLSearchParams(), held, 2026, 12); return r.error ?? new URLSearchParams(r.next).get("q")!; };
  for (const [typed, name] of [["has Gold's Gym been fined", "Gold's Gym"], ["BT CMA fine", "BT"], ["Vp CMA fines", "Vp"], ["GSK fine", "GlaxoSmithKline"], ["has the AA been fined", "The AA"], ["StubHub fine", "StubHub UK"], ["Barclay's fines", "Barclays"]]) expect.soft(read(typed), typed).toContain(`"${name}`);
  // Facebook became Meta, and our records use both names.
  for (const label of ["Facebook", "Meta"]) expect(held.raws(label, "group").sort()).toEqual(["facebook", "facebook servicos online do brasil ltda.", "meta platforms, inc. (facebook)"]);
  expect(read("has Facebook been fined by the CMA")).toBe('"Facebook" CMA fines');
  expect(read("recent CMA fines")).toBe("CMA fines");
});
