import { describe, expect, it } from "vitest";
import { understand } from "./askUnderstanding.js";
import { coreTokens, distance, NameIndex, nameTokens } from "./askNames.js";

const names = new NameIndex(([
  ["GOLDMAN; SACHS & CO.", 3], ["Goldman Sachs International", 2], ["Goldman Sachs & Co. LLC", 1], ["JPMorgan Chase Bank, National Association", 14], ["J.P. Morgan Securities LLC", 23],
  ["Metro Bank PLC", 3], ["Metrobank Card Corp", 1], ["eToro USA LLC", 1], ["ING Bank N.V.", 2], ["Ing. Mario Rossi", 4], ["National Westminster Bank Plc", 3], ["NatWest Markets Plc", 1],
  ["Société Générale", 5], ["Moody’s Investors Service", 2], ["Coinbase, Inc.", 4], ["Starling Bank Limited", 1], ["Revolut Ltd", 1], ["Barkley Lundy", 1], ["Barclays Bank Plc", 9],
] as [string, number][]).map(([name, n]) => ({ raw: name.toLowerCase(), name, n })));
const first = (text: string) => { const match = names.resolve(text); return match.kind === "none" ? "" : match.kind === "match" ? match.label : `${match.why}: ${match.options[0]?.label}`; };

describe("finding the company someone means", () => {
  it("treats different ways of writing a name as the same", () => {
    expect(nameTokens("J.P. Morgan")).toEqual(nameTokens("J P Morgan"));
    expect(nameTokens("Société Générale")).toEqual(["societe", "generale"]);
    expect(coreTokens("Revolut Ltd.")).toEqual(["revolut"]);
    expect(names.raws("Goldman Sachs", "group")).toHaveLength(3);
    expect(names.raws("jp morgan", "group")).toHaveLength(2);
  });
  it("knows everyday short names", () => {
    expect(names.raws("natwest", "group").sort()).toEqual(["national westminster bank plc", "natwest markets plc"]);
    expect(names.raws("ing", "group")).toEqual(["ing bank n.v."]);
  });
  it("only ever offers a misspelling, never picks it", () => {
    for (const [typed, meant] of [["coinbsae", "Coinbase, Inc."], ["starlling", "Starling Bank Limited"], ["revolute", "Revolut Ltd"], ["goldmn sachs", "Goldman Sachs"]]) expect(first(typed)).toBe("spelling: " + meant);
  });
  it("does not swap one company for another", () => {
    expect(first("eToro (UK) Ltd")).toBe("spelling: eToro USA LLC");
    expect(first("Metro Bank")).toBe("Metro Bank PLC");
    expect(names.resolve("Zyxwvut").kind).toBe("none");
  });
  it("counts a swapped pair of letters once", () => {
    expect(distance("coinbsae", "coinbase", 3)).toBe(1);
    expect(distance("abc", "xyz", 1)).toBe(2);
  });
});

it("offers an everyday name the records only hold in full", () => {
  const held = new NameIndex([{ raw: "national westminster bank plc", name: "National Westminster Bank Plc", n: 3 }, { raw: "b y b casa de cambio", name: "B Y B Casa de Cambio", n: 2 }]);
  const match = held.resolve("natwets");
  expect(match.kind === "choices" && match.options.map((option) => option.label)).toEqual(["National Westminster Bank Plc"]);
  expect(held.startsWith(["national", "westminster"])).toBe(true);
  expect(held.startsWith(["by", "b"])).toBe(false);
});
it("finds the Bank of Ireland under its formal name", () => {
  const held = new NameIndex([{ raw: "the governor and company of the bank of ireland", name: "The Governor and Company of the Bank of Ireland", n: 3 }, { raw: "bank of ireland mortgage bank", name: "Bank of Ireland Mortgage Bank", n: 1 }]);
  expect(held.raws("Bank of Ireland", "group")).toHaveLength(2);
});
it.each([
  ["AIB", "Allied Irish Banks, p.l.c."], ["PTSB", "Permanent TSB p.l.c."], ["CSOB", "Československá obchodní banka, a. s."], ["ČSOB", "Československá obchodní banka, a. s."],
  ["RBC", "Royal Bank of Canada"], ["NAB", "National Australia Bank Limited"], ["GTBank", "Guaranty Trust Bank (UK) Limited"], ["BNY Mellon", "Bank of New York Mellon"],
])("finds %s under its full name", (short, full) => {
  const held = new NameIndex([full, "NAB Bank, Chicago, IL", "TSB Bank plc", "CCB Financial Corporation"].map((name) => ({ raw: name.toLowerCase(), name, n: 1 })));
  const match = held.resolve(short);
  expect(match.kind === "match" && held.raws(match.label, match.scope)).toEqual([full.toLowerCase()]);
});

describe("bank names that hold a place or an ordinary word", () => {
  const held = new NameIndex(["Allied Irish Banks, p.l.c.", "Bank of Ireland", "Bank of Ireland Mortgage Bank", "National Australia Bank Limited"].map((name) => ({ raw: name.toLowerCase(), name, n: 2 })));
  const read = (question: string) => understand(question, new URLSearchParams(), held, 2026, 12);
  it("offers both banks, and does not search in Ireland", () => {
    for (const question of ["compare AIB and Bank of Ireland", "Bank of Ireland vs AIB", "AIB and Bank of Ireland fines"]) {
      const choices = read(question).choices ?? [];
      expect(choices.map(({ next }) => new URLSearchParams(next).get("q")).sort(), question).toEqual(['"AIB" fines', '"Bank of Ireland" fines'].map((q) => q.replace('"AIB"', choices.some(({ next }) => next.includes("AIB")) ? '"AIB"' : '"Allied Irish Banks, p.l.c."')).sort());
      expect(choices.flatMap(({ notes }) => notes ?? []), question).toEqual([]);
    }
  });
  it("tells the bank from the verb", () => {
    expect(new URLSearchParams(read("who did the FCA nab in 2024").next).get("q")).toBe("FCA fines 2024");
    for (const question of ["has NAB been fined", "which fines has NAB had", "NAB fines"]) expect(read(question).next, question).toContain("National+Australia+Bank");
  });
});

describe("faults found by asking the live site", () => {
  const held = new NameIndex(["LA BANQUE POSTALE", "Banque Postale", "LE CRÉDIT LYONNAIS", "société CARDIF ASSURANCE VIE", "Société Générale", "Bank of England", "Belfius Bank SA/NV"].map((name) => ({ raw: name.toLowerCase(), name, n: 1 })));
  const read = (question: string, params = "") => understand(question, new URLSearchParams(params), held, 2026, 12);
  it("finds French names with or without their article", () => {
    for (const typed of ["Banque Postale", "La Banque Postale"]) {
      const match = held.resolve(typed);
      expect(match.kind === "match" && held.raws(match.label, match.scope).sort(), typed).toEqual(["banque postale", "la banque postale"]);
    }
    expect(read("has Credit Lyonnais been fined").next).toContain("LYONNAIS");
    expect(read("has Cardif been fined").next).toContain("CARDIF");
  });
  it("takes the US bank called Bank of England for the bank", () => {
    for (const question of ["US bank of England FDIC fines", "Bank of England FDIC orders"]) expect(new URLSearchParams(read(question).next).get("q"), question).toContain('"Bank of England"');
    expect(new URLSearchParams(read("Bank of England fines").next).get("q")).toBe("PRA fines");
  });
  it("asks what a bare “why?” is about", () => {
    for (const question of ["why?", "when was that", "who else?"]) expect(read(question).next, question).toBeUndefined();
    expect(read("why?", "ask=1&q=FCA+fines+2024").error).toBeUndefined();
  });
});
