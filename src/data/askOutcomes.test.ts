import { expect, it } from "vitest";
import { askQuery, everyAction, outcomeElsewhere } from "../../server/services/ask.js";
import { BANS_SQL, OUTCOME_SQL } from "../../server/services/askOutcomeSql.js";
import { directAnswer, recordWords } from "./askAnswer.js";
import type { Answer } from "./ask.js";
import { NameIndex } from "./askNames.js";
import { kindAsked, outcomeNotHeld } from "./askOutcomes.js";
import { understand } from "./askUnderstanding.js";

const record = (reason: string) => ({ id: "1", firm: "Alex Example", day: "2026-07-23", amount: null, regulator: "FCA", url: "", reason, warning: null });
const answer = (n: number, reason = "", wider = 0, more = {}) => ({ n, priced: 0, total: 0, regulators: [], years: [], names: [], themes: [], records: n ? [record(reason)] : [], ...(wider ? { wider: { n: wider, priced: 0, total: 0, q: "", same: 0, words: 0, ...more } } : {}) }) as unknown as Answer;
const options = { firm: "Alex Example", fines: false, byValue: false, kind: "bans" as const };
const rows = ["Robin Crispin William Odey", "Upper Tribunal upholds Crispin Odey ban", "James Edward Staley", "JAMES STANLEY GOSSETT", "National Westminster Bank Plc",
  "The Royal Bank of Scotland plc and National Westminster Bank plc", "HSBC UK Bank plc, HSBC Bank plc, and Marks and Spencer Financial Services plc", "Monzo Bank Limited", "Citigroup Global Markets Asia Limited’s former responsible officer Richard Charles Heyes", "Barclays Bank PLC", "Deutsche Bank AG", "Goldman Sachs & Co. LLC"]
  .map((name) => ({ raw: name.toLowerCase(), name, n: 1 }));
const names = new NameIndex(rows);
const ask = (...turns: string[]) => {
  let params = new URLSearchParams(), read = {} as ReturnType<typeof understand>;
  for (const turn of turns) { read = understand(turn, params, names, 2026, 12); if (read.next) params = new URLSearchParams(read.next); }
  return { ...read, params };
};

it("never says yes to a ban that the records do not show", () => {
  expect(directAnswer("whether", answer(0, "", 84), options)).toBe("None of the 84 enforcement records we hold for Alex Example mentions a ban or prohibition. That does not prove there has been none.");
  expect(directAnswer("whether", answer(0, "", 1), options)).toContain("does not mention a ban");
  // A ban from another year, or wording the rule is unsure about, must never become "none".
  expect(directAnswer("whether", answer(0, "", 3, { same: 1, words: 1 }), options)).toBe("We found none for exactly that, but we hold 1 ban or prohibition record for Alex Example outside what you asked for.");
  for (const words of [2, null]) expect(directAnswer("whether", answer(0, "", 3, { words }), options)).toMatch(/no confirmed ban .* Open the records to be sure/);
  const held = directAnswer("whether", answer(1, "We imposed a prohibition."), options);
  expect(held).toContain("1 record for Alex Example that mentions a ban or prohibition (FCA, 23 July 2026)");
  expect(held).not.toMatch(/^yes/i);
});
it("says when a ban is still before the tribunal", () => {
  expect(directAnswer("whether", answer(1, "The FCA has decided to ban him. He has referred the Decision Notice to the Upper Tribunal."), options)).toContain("referred to the Upper Tribunal, so it is not final on this record");
});
it("tells bans, warnings and fines apart", () => {
  expect(kindAsked("has barclays been banned")).toBe("bans");
  expect(kindAsked("fca warnings 2025")).toBe("warnings");
  expect(kindAsked("fined or banned")).toBe("actions");
  expect(kindAsked("fined for prohibited transactions")).toBeUndefined();
  expect(kindAsked("has hsbc been suspended")).toBe("suspensions");
  expect(kindAsked("has barclays lost its licence")).toBe("licences");
  expect(kindAsked("was their authorisation withdrawn")).toBe("licences");
  expect(kindAsked("was he jailed")).toBe("convictions");
  expect(kindAsked("banned or suspended")).toBe("actions");
  expect(kindAsked("fined for operating without a licence")).toBeUndefined();
  expect(outcomeNotHeld("has hsbc been struck off")).toBe("struck off");
  expect(ask("has monzo been banned").params.get("kind")).toBe("bans");
  expect(ask("FCA prohibitions in 2025").params.get("kind")).toBe("bans");
  expect(ask("monzo fines", "only bans", "what about 2024?").params.get("kind")).toBe("bans");
  expect(ask("monzo bans", "what about fines?").params.get("kind")).toBeNull();
  expect(ask("has monzo been arrested").params.get("want")).toBeNull();
  expect(ask("has monzo been suspended").params.get("kind")).toBe("suspensions");
  const sql = (kind: string) => askQuery({ ask: "FCA actions 2025", askKind: kind })!.text;
  expect(sql("bans")).toContain("PROHIBITION");
  expect(sql("bans")).not.toContain("trusted_amount_gbp>0 AND requires_amount_review");
  expect(sql("warnings")).toContain("PUBLIC_CENSURE");
  expect(sql("actions")).not.toContain("PROHIBITION");
});
it("offers a person’s full name, and never a headline or a different surname", () => {
  for (const typed of ["has Crispin Odey been fined", "Robin Odey"]) expect(ask(typed).choices?.map((choice) => choice.label)).toEqual(["Robin Crispin William Odey"]);
  for (const typed of ["has Jes Staley been banned", "James Staley"]) expect(ask(typed).choices?.map((choice) => choice.label)).toEqual(["James Edward Staley"]);
  expect(ask("has Jes Staley been banned").params.get("q")).toBeNull();
});
it("counts a fine shared with another company", () => {
  expect(names.raws("NatWest", "group")).toHaveLength(2);
  expect(new URLSearchParams(ask("has Marks and Spencer been fined").next).get("q")).toContain("Marks and Spencer Financial Services");
  expect(new URLSearchParams(ask("DB fines").next).get("q")).toContain("Deutsche Bank AG");
});
it("compares years, and does not answer for everyone when a follow-up is unclear", () => {
  const more = ask("FCA fines 2024", "more than last year?");
  expect(more.params.get("want")).toBe("years");
  expect(more.params.get("q")).toContain("2024 and 2025");
  const years = { ...answer(3), years: [{ label: "2025", n: 1, total: 5 }, { label: "2024", n: 2, total: 0 }] } as unknown as Answer;
  expect(directAnswer("years", years, { ...options, years: [2023, 2024, 2025] })).toBe("2023: 0 records. 2024: 2 records. 2025: 1 record, £5.");
  expect(ask("has monzo been fined", "why?", "who else?").error).toContain("Who else for what?");
  expect(ask("has monzo been fined", "is that a lot?").error).toContain("can’t say whether");
  expect(ask("'; DROP TABLE fines;--").next).toBeUndefined();
});
it("says when a question reaches back before our UK records, and asks about unclear fines only for one firm or regulator", () => {
  expect(ask("why was barclays fined in 2012").notes?.join()).toContain("start in 2013");
  expect(everyAction({ ask: '"Barclays PLC" fines', askKind: "fines" })).toMatchObject({ askKind: "actions", askRecords: "1" });
  expect(everyAction({ ask: "FCA fines", askKind: "fines" })).toMatchObject({ askKind: "actions" });
  expect(everyAction({ ask: "UK fines", askKind: "fines" })).toBeNull();
});
it("knows how regulators word a ban, and what is not one", () => {
  // The same patterns the database runs, tried on wording from real records.
  const [quick, banned, not] = [...BANS_SQL.matchAll(/~\* '([^']+)'/g)].map((match) => new RegExp(match[1].replaceAll("\\y", "\\b"), "i"));
  const isBan = (text: string) => quick.test(text) && banned.test(text) && !not.test(text);
  for (const text of ["We have prohibited Mr Example from performing any function", "We imposed a prohibition.", "imposed a temporary five-year ban on both", "Respondent is barred from associating with any member firm", "SFC bans Alex Example for life",
    "The FCA has decided to ban a father and son", "Tribunal upholds FCA ban on pair involved in pension advice", "Debarment order", "The SFC has also prohibited Mr Example, a former director", "imposed a permanent ban"]) expect(isBan(text), text).toBe(true);
  for (const text of ["FCA proposes ban on debt packager referral fees", "watchdog proposes to ban debt packager referral fees", "in the retail bank sector", "the Act, which prohibits holding out as a provider", "a licence to cultivate a prohibited plant", "FCA bans CMC's misleading adverts", "agreements with candidates that prohibited them from disclosing", "associating while suspended and statutorily disqualified", "the Act prohibits a business operator from providing services"]) expect(isBan(text), text).toBe(false);
  expect(BANS_SQL).not.toContain("LICENCE_OR_PROHIBITION");
  expect(outcomeElsewhere({ ask: "x", askKind: "bans", askYear: "2020" }, { ask: "y", askYear: "" })).toMatchObject({ same: { askKind: "bans", askYear: "", ask: "y" }, words: { askKind: "bans-words" } });
});
it("gives the date and the reason for a ban with the same care as whether there was one", () => {
  const one = answer(1, "The trader agreed to be barred. The firm paid a penalty.");
  for (const want of ["when", "why"] as const) {
    const said = directAnswer(want, one, options);
    expect(said).toContain("1 record for Alex Example that mentions a ban or prohibition (FCA, 23 July 2026)");
    expect(said).toContain("to check whether it still stands");
    expect(recordWords("bans", one)).toEqual([{ id: "1", text: "The trader agreed to be barred.", source: "FCA, 23 July 2026" }]);
    expect(directAnswer(want, answer(1, "The FCA has decided to ban him. He has referred the Decision Notice to the Upper Tribunal."), options)).toContain("not final on this record");
    expect(directAnswer(want, answer(0, "", 84), options)).toContain("None of the 84");
  }
  expect(directAnswer("when", { ...answer(9, "Banned.") }, options)).toContain("The most recent is FCA, dated 23 July 2026.");
  expect(directAnswer("when", answer(0), { ...options, kind: "fines", fines: true })).toContain("no date to give");
});
it("reads an outcome it cannot sort by without changing the subject", () => {
  for (const typed of ["has barclays been struck off", "was barclays sued?"]) {
    const read = ask(typed), next = new URLSearchParams(read.next);
    expect(next.get("q"), typed).toMatch(/^"Barclays.*" actions$/);
    expect(read.notes?.join(), typed).toContain("I can’t pick out");
    expect(read.notes?.join(), typed).not.toContain("I didn’t use");
  }
});
it("finds a person named inside a record about their old firm", () => {
  expect(ask("has Richard Heyes been banned?").choices?.map((choice) => choice.label).join()).toContain("Richard Charles Heyes");
});
it("never takes a suspended fine, a quoted maximum sentence or a possible withdrawal for the real thing", () => {
  // The same patterns the database runs. A negated one must not match, and each other one must.
  const rule = (sql: string) => (text: string) => {
    const strip = sql.match(/regexp_replace\(concat_ws\(' ',breach_type,summary\),'([^']+)'/)?.[1];
    const js = (pattern: string) => new RegExp(pattern.replaceAll("\\y", "\\b"), "i");
    const rest = strip ? text.replace(new RegExp(strip.replaceAll("\\y", "\\b"), "gi"), " ") : text;
    return [...sql.matchAll(/(!?)~\* '([^']+)'/g)].every(([, not, pattern]) => js(pattern).test(rest) !== !!not);
  };
  const cases = {
    suspensions: [["Respondent is suspended for nine months, fined $10,000", "SFC suspends Alex Example for 10 months", "has suspended the Collective Investment Scheme Licence of Example", "Suspension of CIF licence", "was sanctioned with a suspension by the regulator"],
      ["financial penalty of R412 095 (R264 455 suspended on conditions)", "financial penalty of R30.5 million of which R15.25 million is suspended on conditions", "SFC suspends dealings in Example shares", "Suspension of trading of shares", "subject to SEC trading suspension orders", "has been handed a suspended sentence", "USD 5,000,000 of the penalty is suspended subject to the order"]],
    licences: [["Withdrawal of CIF authorisation", "SFC revokes the licence of Example", "We imposed a cancellation of Part 4A permissions", "Example, LLC is expelled from FINRA membership"],
      ["commencement of proceedings for the possible withdrawal of the CIF licence", "The Authority proposes to cancel the registration of the Registrant", "withdrew its application for authorisation"]],
    convictions: [["The Magistrates’ Court today convicted Mr Example", "following his conviction for fraud", "after he pleaded guilty", "was sentenced to 12 months"],
      ["Statutory penalty: imprisonment for up to 5 years after being convicted", "disclosed criminal conviction data", "they pleaded not guilty", "SEC Charges Twice-Convicted Fraudster Alex Sample and Five Others", "run by someone now serving a 50-year prison sentence"]],
  } as const;
  for (const [kind, [yes, no]] of Object.entries(cases)) {
    const { sure } = OUTCOME_SQL[kind as keyof typeof cases];
    const tagged = sure.includes("LICENCE_REVOCATION") ? sure.slice(sure.indexOf(" OR ")) : sure;
    expect(sure, kind).toContain("regulator<>'FSS'");
    for (const text of yes) expect(rule(tagged)(text), kind + ": " + text).toBe(true);
    for (const text of no) expect(rule(tagged)(text), kind + ": " + text).toBe(false);
  }
});
it("shows who a ban was on in the words on the record", () => {
  const two = { ...answer(2), records: ["SFC bans Example Limited’s former officer Alex Sample for life.", "The firm was reprimanded. The SFC has also prohibited Mr Sam Other from re-entering the industry."].map((reason, at) => ({ ...record(reason), id: String(at) })) } as unknown as Answer;
  expect(recordWords("bans", two).map((said) => said.text)).toEqual(["SFC bans Example Limited’s former officer Alex Sample for life.", "The SFC has also prohibited Mr Sam Other from re-entering the industry."]);
  expect(recordWords("suspensions", answer(1, "A penalty of R10 of which R5 is suspended on conditions was imposed."))).toEqual([]);
  expect(recordWords("bans", { ...two, n: 9 })).toEqual([]);
  // Wording we wrote from a table is never shown as a quotation.
  expect(recordWords("bans", { ...answer(1), records: [{ ...record("Alex Example: FDIC removal and prohibition order issued today."), regulator: "FDIC" }] } as unknown as Answer)).toEqual([]);
});
it("covers the Bank of England, and never says the PRA alone took its actions", () => {
  for (const typed of ["PRA fines 2024", "Bank of England fines 2024"]) expect(ask(typed).params.get("q"), typed).toBe("PRA fines 2024");
  const { text, params } = askQuery({ ask: "PRA fines 2024", askKind: "fines" })!;
  expect(params[0]).toEqual(["PRA"]);
  expect(text).toContain("WHEN regulator='PRA' THEN 'Bank of England (PRA)'");
});
it("asks which Bank of England is meant when it is the one that was fined", () => {
  const read = understand("has the Bank of England been fined?", new URLSearchParams(), new NameIndex([{ raw: "bank of england", name: "Bank of England", n: 3 }]), 2026, 12);
  expect(read.next).toBeUndefined();
  expect(read.choices?.map((choice) => [choice.label, new URLSearchParams(choice.next).get("q")])).toEqual([["Fines by the Bank of England", "PRA fines"], ["The US bank called Bank of England", '"Bank of England" fines']]);
  const banned = understand("was the Bank of England banned?", new URLSearchParams(), names, 2026, 12);
  expect(new URLSearchParams(banned.choices![0].next).get("kind")).toBe("bans");
  expect(ask("has the Bank of England ever received a fine?").next).toBeUndefined();
  expect(ask("who has the Bank of England fined").params.get("q")).toContain("PRA");
});
it("does not quote our own “fined €0” lead-in", () => {
  const dnb = { ...answer(1), records: [{ ...record("Example B.V. fined €0 by DNB for De Nederlandsche Bank (DNB) revoked the trust office licence of Example B.V. on 5 May 2021."), regulator: "DNB" }] } as unknown as Answer;
  expect(recordWords("licences", dnb)[0].text).toBe("De Nederlandsche Bank (DNB) revoked the trust office licence of Example B.V. on 5 May 2021.");
});
it("does not take a firm and a city for a person", () => {
  const held = new NameIndex([{ raw: "jpmorgan chase bank", name: "JPMorgan Chase Bank", n: 14 }, { raw: "jpmorgan securities llc", name: "JPMorgan Securities LLC", n: 9 }, { raw: "peter j london", name: "PETER J LONDON", n: 1 }]);
  expect(understand("jp morgan london fines", new URLSearchParams(), held, 2026, 12).next).toContain("JPMorgan");
});
it("still offers a person whose first names match a firm", () => {
  const held = new NameIndex([...["Michael James Capital LLC", "Michael James Wealth LLC"].map((name) => ({ raw: name.toLowerCase(), name, n: 5 })), { raw: "mr. michael james sample", name: "Mr. Michael James Sample", n: 1 }]);
  expect(understand("has michael james sample been banned?", new URLSearchParams(), held, 2026, 12).choices?.map(({ label }) => label)).toEqual(["Mr. Michael James Sample"]);
});
it("reads a firm the same way with or without “the”", () => {
  const held = new NameIndex([["Bank of America, National Association", 9], ["Bank of America Corporation", 4], ["Bank of America Securities LLC", 3]].map(([name, n]) => ({ raw: String(name).toLowerCase(), name: String(name), n: Number(n) })));
  const read = (q: string) => understand(q, new URLSearchParams(), held, 2026, 12).next;
  expect(read("how much has the bank of america paid")).toBe(read("how much has bank of america paid"));
  expect(read("how much has the bank of america paid")).toContain("scope=group");
});
it("never swaps one person for another with a similar name", () => {
  const held = new NameIndex(["David Sample", "David Sample Whiting", "Marcelo Example Moretti", "Marcelo Jose Other", "Marcelo Jose Another", "Society for Savings", "Society of Examples", "Mr. Robert Sample Generales"].map((name) => ({ raw: name.toLowerCase(), name, n: 1 })));
  const reply = (q: string) => { const read = understand(q, new URLSearchParams(), held, 2026, 12); return read.next ? new URLSearchParams(read.next).get("q") : read.choices?.map(({ label }) => label).join(); };
  expect(reply("has david sample whiting been banned")).toContain('"David Sample Whiting"');
  expect(reply("has marcelo example moretti been banned")).toContain('"Marcelo Example Moretti"');
  expect(reply("has society for savings been fined")).toContain('"Society for Savings"');
  expect(reply("has robert sample generales been banned")).toContain("Mr. Robert Sample Generales");
});

it("says when a filter cannot be applied, instead of dropping it", () => {
  expect(ask("", "who has been banned for life").notes?.join(" ")).toMatch(/can’t filter bans by how long/);
  expect(ask("", "FCA bans in the last five years").notes?.join(" ") ?? "").not.toMatch(/how long/);
  expect(ask("", "who was jailed in 2024").notes?.join(" ")).toMatch(/every kind, not only prison.*year is when the regulator acted/);
});
it("takes the American Bank of England only when the question names it that way", () => {
  const us = new NameIndex([{ raw: "bank of england", name: "Bank of England", n: 3 }]);
  const firm = (typed: string) => new URLSearchParams(understand(typed, new URLSearchParams(), us, 2026, 12).next ?? "").get("q") ?? "";
  for (const typed of ["has the US bank Bank of England been fined?", "what about the US bank called Bank of England?"]) expect(firm(typed)).toContain('"Bank of England"');
  for (const typed of ["show us Bank of England fines", "American firms fined by the Bank of England"]) expect(firm(typed)).not.toContain('"Bank of England"');
});
it("does not take “show us” for a country, or the US group for its German bank", () => {
  expect(ask("show us FCA fines").params.get("q")).toBe("FCA fines");
  const banks = new NameIndex(["J.P. Morgan", "J.P. Morgan SE", "JP Morgan SE"].map((name) => ({ raw: name.toLowerCase(), name, n: 1 })));
  expect(banks.raws("J.P. Morgan SE", "company").sort()).toEqual(["j.p. morgan se", "jp morgan se"]);
});
