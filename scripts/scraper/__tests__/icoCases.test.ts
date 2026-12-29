import { describe, expect, it } from "vitest";
import { planIco, type StoredIco } from "../../corrections/icoCases.js";
import { classifyEnforcementOutcome } from "../../../src/data/enforcementOutcomes.js";
import { ICO_ACTIONS, icoAction, icoCategories, icoFine, icoNoticeSum, icoParty, parseIcoSearchResponse, withNoticeSums } from "../lib/icoCases.js";

const at = (name: string) => `https://ico.org.uk/action-weve-taken/enforcement/2026/01/${name}/`;
const row = (id: string, party: string, name: string, text: string, amount: number | null = null): StoredIco =>
  ({ id, party, date: "2026-02-03", url: at(name), text, amount, type: "Data protection monetary penalty", categories: ["DATA_PROTECTION"] });

describe("ICO cases", () => {
  it.each([
    ["allay-claims-ltd-mpn", "MPN and EN issued to Allay Claims Ltd", "", "fine"],
    ["green-spark-energy-ltd-monetary-penalty-notice", "GSE was investigated", "", "fine"],
    ["tmac-ltd-en", "the ICO issued a monetary penalty of £100,000 and an enforcement notice", "", "notice"],
    ["zmluk-limited", "ZMLUK Limited were issued with an MPN due to sending unsolicited emails.", "", "fine"],
    ["birthlink", "The Information Commissioner’s Office (ICO) has fined Scottish charity Birthlink £18,000", "", "fine"],
    ["police-service-of-scotland", "The ICO has fined the Police Service of Scotland £66,000 and issued a Reprimand", "", "fine"],
    ["ministry-of-justice", "A reprimand has been issued after an unauthorised disclosure. It named a sentenced prisoner.", "", "reprimand"],
    ["crown-prosecution-service-1", "Crown Prosecution Service", "", "unstated"],
    ["serco-leisure", "Serco Leisure and seven trusts have been issued enforcement notices", "", "notice"],
    ["jason-blake", "The director of a care home has been fined for refusing to respond to a request", "", "prosecution"],
    ["rizwan-manjra-proceeds-of-crime-act", "We have secured a £355,000 confiscation order", "", "prosecution"],
    ["north-yorkshire-county-council", "Two envelopes were sent to different recipients.", "", "unstated"],
    ["north-yorkshire-county-council", "Two envelopes were sent to different recipients.", "Reprimands", "reprimand"],
  ])("reads what the ICO did: %s", (name, text, label, action) => {
    expect(icoAction(at(name), text, label)).toBe(action);
  });

  it("takes the fine and not a later sum, and never a court order", () => {
    expect(icoFine("fine", "£247,590 penalty imposed on MediaLab.AI, Inc. The penalty was £393,000 before a reduction.")).toBe(247590);
    expect(icoFine("prosecution", "We have secured a £355,000 confiscation order")).toBeNull();
    expect(icoFine("reprimand", "The council lost £5,000")).toBeNull();
  });

  it("keeps the kind of notice out of the name, and marks only fines as fines", () => {
    expect(icoParty("Money Bubble Ltd MPN")).toBe("Money Bubble Ltd");
    expect(icoCategories("fine", ["OTHER"])).toEqual(["DATA_PROTECTION", "MONETARY_PENALTY"]);
    expect(icoCategories("notice", ["DATA_PROTECTION", "MONETARY_PENALTY"])).toEqual(["DATA_PROTECTION"]);
  });

  it("never calls a fine we have no amount for, or an unknown outcome, non-monetary", () => {
    const says = (action: keyof typeof ICO_ACTIONS) => classifyEnforcementOutcome({ breachType: ICO_ACTIONS[action], breachCategories: icoCategories(action, []), summary: "Calls were made to 40 people." }).monetaryPenaltyStatus;
    expect(Object.keys(ICO_ACTIONS).map((action) => [action, says(action as keyof typeof ICO_ACTIONS)])).toEqual([["fine", "undisclosed"], ["notice", "none"], ["reprimand", "none"], ["prosecution", "none"], ["unstated", "unknown"]]);
  });

  it("counts a fine and its enforcement notice once, and says when no more is known", () => {
    const { cases, change, hide } = planIco([
      row("en", "Cover Appliance Limited", "cover-appliance-limited-en", "The company was fined £200,000", 200000),
      row("mpn", "Cover Appliance Ltd", "cover-appliance-ltd-mpn", "The company was fined £200,000", 200000),
      row("poca", "R Person – Proceeds of Crime Act", "r-person-proceeds-of-crime-act", "We have secured a £355,000 confiscation order", 355000),
    ]);
    expect(cases).toHaveLength(2);
    expect(hide).toEqual([{ id: "en", keep: "mpn", party: "Cover Appliance Limited" }]);
    expect(change.find((item) => item.row.id === "poca")?.next).toMatchObject({ party: "R Person", amount: null, type: "Data protection prosecution" });
  });

  it("settles after one run", () => {
    const first = planIco([row("mpn", "TMAC Ltd MPN", "tmac-ltd-mpn", "a monetary penalty of £100,000", 100000)]).change[0];
    expect(planIco([{ ...first.row, ...first.next, type: first.next.type }]).change).toEqual([]);
  });

  it("collects one record for a case whose two pages are both listed", () => {
    const meta = "12 December 2024, Monetary penalties, Finance insurance and credit";
    const records = parseIcoSearchResponse({ results: [
      { title: "Money Bubble Ltd EN", url: "/action-weve-taken/enforcement/2024/12/money-bubble-ltd-en/", filterItemMetaData: meta.replace("Monetary penalties", "Enforcement notices"), description: "fined £120,000" },
      { title: "Money Bubble Ltd MPN", url: "/action-weve-taken/enforcement/2024/12/money-bubble-ltd-mpn/", filterItemMetaData: meta, description: "fined £120,000" },
    ] });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ firmIndividual: "Money Bubble Ltd", identityFirm: "Money Bubble Ltd MPN", amount: 120000, firmCategory: "Finance insurance and credit" });
  });
});

describe("a fine whose sum is only in the notice", () => {
  const decision = "The Commissioner has decided to issue ACME Ltd with a monetary penalty under section 55A of the Data Protection Act 1998 in the sum of £ 240, 000 (two hundred and forty thousand pounds).";
  it("reads the sum the notice sets, and nothing when it is unclear", () => {
    expect(icoNoticeSum(decision)).toBe(240_000);
    expect(icoNoticeSum(`${decision} An earlier penalty was in the sum of £50,000.`)).toBeNull();
    expect(icoNoticeSum("Turnover was in the sum of £900,000.")).toBeNull();
  });
  it("opens recent fines only, and survives a notice it cannot open", async () => {
    const list = (date: string) => parseIcoSearchResponse({ results: [{ title: "ACME Ltd MPN", url: "/action-weve-taken/enforcement/acme-ltd-mpn/", description: "Nuisance calls.", filterItemMetaData: `${date}, Monetary penalties, Marketing` }] });
    const read = { page: async () => '<a href="/media2/x/monetary-penalty-notice-acme.pdf">Notice</a>', pdf: async () => decision };
    const today = new Date("2026-12-29");
    expect((await withNoticeSums(list("10 December 2026"), read, today, 0))[0].amount).toBe(240_000);
    expect((await withNoticeSums(list("10 December 2024"), read, today, 0))[0].amount).toBeNull();
    expect((await withNoticeSums(list("10 December 2026"), { ...read, pdf: async () => { throw new Error("down"); } }, today, 0))[0].amount).toBeNull();
  });
});
