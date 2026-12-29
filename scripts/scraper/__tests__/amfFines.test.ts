import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AmfSplit } from "../../corrections/amfSplits.js";
import { amfPartySummary, amfReleaseText, parseAmfMoney, readAmfFines } from "../lib/amfFines.js";
import { transformDecision, type AMFRecord } from "../scrapeAmf.js";

const splitData = JSON.parse(readFileSync(join(process.cwd(), "scripts/corrections/data/amfRespondentSplits.json"), "utf8")) as { splits: AmfSplit[] };
const shares = (title: string, text: string) => readAmfFines(title, text).parties.map((p) => [p.name, p.amount]);

describe("each party's own AMF fine", () => {
  it("gives a firm and its director their own fines", () => {
    const read = readAmfFines(
      "The AMF Enforcement Committee fines a financial investment advisor and its director a total of €380,000",
      "In its decision of 8 December 2026, the Enforcement Committee imposed fines of €300,000 and €80,000 respectively on MC Finances and its director, Claudio Muskus. It also imposed a five-year ban on both of them.",
    );
    expect(read).toEqual({ unclear: false, total: 380_000, parties: [
      { name: "MC Finances", amount: 300_000, individual: false }, { name: "Claudio Muskus", amount: 80_000, individual: true }] });
  });

  it("does not take the M of M Capital Partners for Monsieur", () => {
    expect(shares("fines an asset management company and its directors",
      "The Enforcement Committee imposed fines of €200,000, €70,000 and €35,000 respectively on M Capital Partners and its directors, Rudy Secco and Stéphanie Minissier, for breaches of several professional obligations."))
      .toEqual([["M Capital Partners", 200_000], ["Rudy Secco", 70_000], ["Stéphanie Minissier", 35_000]]);
  });

  it("reads the other ways the releases put it", () => {
    expect(shares("fines a provider and its director a total of €850,000", "The Enforcement Committee fined Bourse Direct €800,000 and its director, Ms Catherine Nini, €50,000 for failings in the system for reporting transactions."))
      .toEqual([["Bourse Direct", 800_000], ["Catherine Nini", 50_000]]);
    expect(shares("fines an advisor and its directors", "The Enforcement Committee imposed a fine of €300,000 on Kerdiz Finance et Conseil, and fines of €75,000 euros each on its directors at the time of the facts, Anthony Finck and Marc Peuvrier."))
      .toEqual([["Kerdiz Finance et Conseil", 300_000], ["Anthony Finck", 75_000], ["Marc Peuvrier", 75_000]]);
    expect(shares("fines three individuals a total of €590,000", "The Enforcement Committee imposed fines of €500,000 on Frédéric Marty, €60,000 on Adriana Marglewska and €30,000 on Olivier Blin for price manipulation."))
      .toEqual([["Frédéric Marty", 500_000], ["Adriana Marglewska", 60_000], ["Olivier Blin", 30_000]]);
    expect(shares("fines Sogenial Immobilier and its chairman a total of €180,000", "The Enforcement Committee fined Sogenial Immobilier, an asset management company, and its chairman, Jean-Marie Souclier, €150,000 and €30,000 respectively for breaches."))
      .toEqual([["Sogenial Immobilier", 150_000], ["Jean-Marie Souclier", 30_000]]);
    expect(shares("has imposed a fine of 7 million euros on Crédit Lyonnais", "The Enforcement Committee imposed a fine of 7 million euros, together with a reprimand, on Crédit Lyonnais for breaches in the conduct of its discretionary management business."))
      .toEqual([["Crédit Lyonnais", 7_000_000]]);
  });

  it("leaves the amount open instead of adding up a range or guessing a share", () => {
    const range = readAmfFines("imposes fines totalling €4,150,000 on four legal entities and three natural persons",
      "The Enforcement Committee imposed fines of between €50,000 and €300,000 on Auplata and Didier Tamagno, its former CEO.");
    expect(range).toEqual({ parties: [], unclear: true, total: 4_150_000 });
    expect(readAmfFines("fines an advisor and its director a total of €90,000", "The Enforcement Committee imposed fines of €50,000 and €20,000 respectively on Alpha Conseil and its director, Jean Petit.").unclear).toBe(true);
    expect(readAmfFines("fines MND and its director", "The Enforcement Committee imposed a fine of €500,000 on MND and €250,000 on its director for breaches.").parties).toEqual([]);
    expect(readAmfFines("Two decisions of the AMF Enforcement Committee: fines on two providers", "The Committee handed down a fine of one million euros against Alpha Banque.")).toEqual({ parties: [], unclear: true, total: null });
    expect(readAmfFines("sanctions Alpha Trading and Beta Paris", "The Enforcement Committee handed down a penalty of €5 million to Alpha Trading for market manipulation. It also handed down a penalty in the same amount to Beta Paris.").unclear).toBe(true);
  });

  it("does not take money the business handled for the fine", () => {
    expect(shares("fines Alpha Gestion", "The Enforcement Committee imposed a financial penalty of €600,000 on Alpha Gestion. The company managed nearly €1.5 billion of assets."))
      .toEqual([["Alpha Gestion", 600_000]]);
    expect(parseAmfMoney("€3.5 million")).toBe(3_500_000);
  });

  it("never reads the headlines of other cases at the foot of the page", () => {
    const page = "Home Print Download The AMF clears Alpha Gestion In its decision of 5 May 2024, the Enforcement Committee cleared Alpha Gestion. Keywords Investment advice On the same topic 1 June 2024 The AMF fines a provider and its director a total of €850,000";
    expect(amfReleaseText(page, "The AMF clears Alpha Gestion")).toBe("In its decision of 5 May 2024, the Enforcement Committee cleared Alpha Gestion.");
  });
});

describe("AMF rows", () => {
  const record: AMFRecord = {
    firm: "Alpha Conseil", amount: 300_000, currency: "EUR", date: "2027-01-05", breach: "Regulatory violations", theme: "", listingUrl: "https://www.amf-france.org/en/list",
    link: "https://www.amf-france.org/en/alpha", summary: "In its decision of 4 January 2027, the Enforcement Committee imposed fines.", otherFines: [{ name: "Jean Petit", amount: 80_000, individual: true }],
  };

  it("stores one row per party, and the firm keeps the row it always had", () => {
    const rows = transformDecision(record);
    expect(rows.map((r) => [r.firmIndividual, r.amount, r.amountEur, r.firmCategory])).toEqual([["Alpha Conseil", 300_000, 300_000, "Financial Institution"], ["Jean Petit", 80_000, 80_000, "Individual"]]);
    expect(new Set(rows.map((r) => r.contentHash)).size).toBe(2);
    expect(rows[0]!.contentHash).toBe(transformDecision({ ...record, firm: "Other spelling", otherFines: undefined })[0]!.contentHash);
    expect(rows[1]!.summary).toBe("Fine on Jean Petit: €80,000. In its decision of 4 January 2027, the Enforcement Committee imposed fines.");
  });

  it("adds no second copy of a decision already split by hand", () => {
    expect(transformDecision({ ...record, link: splitData.splits[0]!.noticeUrl })).toHaveLength(1);
  });
});

it("knows a person named without a title in the ruling, and never drops a party the ruling names separately", () => {
  const people = readAmfFines("The AMF Enforcement Committee fines two individuals a total of €560,000", "The Committee imposed fines of €500,000 on Jean Petit and €60,000 on Alpha Gestion. The Committee found that Mr Petit had used inside information.");
  expect(people.parties.map((p) => [p.name, p.individual])).toEqual([["Jean Petit", true], ["Alpha Gestion", false]]);
  expect(readAmfFines("The AMF Enforcement Committee fines a firm", "The Committee fined Alpha Capital €300,000. Jean Dupont received a €50,000 penalty.")).toMatchObject({ parties: [], unclear: true });
});

describe("AMF decisions split by hand", () => {
  it.each(splitData.splits.map((s) => [s.parts[0]!.firm, s] as const))("%s", (_name, split) => {
    // A single line is here only because a court changed the fine afterwards.
    expect(split.parts.length > 1 || /Court of Appeal|Conseil d'Etat/.test(split.lead)).toBe(true);
    expect(new Set(split.parts.map((p) => p.firm)).size).toBe(split.parts.length);
    for (const part of split.parts) {
      expect(part.amount).toBeGreaterThan(0);
      expect(["Company", "Individual"]).toContain(part.category);
    }
    expect(split.decisionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(split.lead.length).toBeGreaterThan(60);
    expect(amfPartySummary({ name: split.parts[0]!.firm, amount: split.parts[0]!.amount }, split.lead)).not.toContain("—");
  });

  it("opens with the party's own fine as it stands", () => {
    expect(amfPartySummary({ name: "Unnamed individuals (AMF)", amount: 45000 }, "The ruling.")).toBe("Fines on unnamed individuals: €45,000 in total. The ruling.");
    expect(amfPartySummary({ name: "Unnamed firm (AMF)", amount: 5000 }, "The ruling.")).toBe("Fine on an unnamed firm: €5,000. The ruling.");
    expect(amfPartySummary({ name: "Unnamed individual (AMF-A)", amount: 5000 }, "The ruling.")).toBe("Fine on an unnamed individual (A): €5,000. The ruling.");
    expect(amfPartySummary({ name: "Alpha", amount: 5000 }, "The ruling.")).toBe("Fine on Alpha: €5,000. The ruling.");
  });

  it("names each combined row and each notice once", () => {
    expect(new Set(splitData.splits.map((s) => s.originalId)).size).toBe(splitData.splits.length);
    expect(new Set(splitData.splits.map((s) => s.noticeUrl)).size).toBe(splitData.splits.length);
  });
});
