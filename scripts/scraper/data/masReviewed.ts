import { buildEuFineRecord, type DbReadyRecord } from "../lib/euFineHelpers.js";

// The Singapore Government Press Centre does not syndicate every MAS decision.
// Use publication dates as in the press feed. Only sanctions imposed by MAS
// belong here. Court sentences and statutory maxima are not MAS penalties.
const base = "https://www.mas.gov.sg/regulation/enforcement/enforcement-actions/2026/";
const notices = [
  {
    date: "2026-05-25",
    slug: "mas-imposes-%24300000-composition-penalty-on-padang-trust-singapore-pte-ltd-for-aml-cft-breaches",
    title: /Padang Trust/i,
    penalties: [["Padang Trust Singapore Pte. Ltd.", 300_000]],
  },
  {
    date: "2026-10-14",
    slug: "mas-revokes-major-payment-institution-license-of-sir-money-changer-pte-ltd-smc",
    title: /Sir Money Changer/i,
    actions: [["Sir Money Changer Pte. Ltd.", "Licence revocation", "MAS revoked the major payment institution licence effective 15 September 2026."]],
  },
  {
    date: "2026-10-29",
    slug: "mas-issues-prohibition-orders-against-4-individuals-for-offences-under-the-sfa",
    title: /prohibition orders? against (?:four|4) individuals/i,
    actions: [
      ["Mr Huang Yiwen", "Prohibition order", "MAS issued a 13-year prohibition order for market misconduct."],
      ["Mr Tay Sze Chien", "Prohibition order", "MAS issued a seven-year prohibition order for market misconduct."],
      ["Mr Tan Wei Liang", "Prohibition order", "MAS issued a four-year prohibition order for market misconduct."],
      ["Mr Sim Teck Chye", "Prohibition order", "MAS issued a three-year prohibition order for market misconduct."],
    ],
  },
  {
    date: "2026-11-26",
    slug: "mas-revokes-the-cmsl-of-carlton-and-issues-a-po-against-its-director",
    title: /Carlton Partners|Kang Wee Teck/i,
    actions: [
      ["Carlton Partners Asset Management Pte Ltd", "Licence revocation", "MAS revoked the capital markets services licence following repeated regulatory breaches."],
      ["Mr Kang Wee Teck Victor", "Prohibition order", "MAS issued a three-year prohibition order against the executive director over compliance failures."],
    ],
  },
  {
    date: "2026-12-15",
    slug: "mas-issues-prohibition-order-against-mr-chan-chuen-tong",
    title: /Chan Chuen Tong/i,
    actions: [["Mr Chan Chuen Tong", "Prohibition order", "MAS issued a two-year prohibition order over trading on another person's instructions."]],
  },
  {
    date: "2026-12-23",
    slug: "mas-imposes-composition-penalties-against-six-major-payment-institutions",
    title: /(?:six|6) major payment institutions/i,
    penalties: [
      ["Fast and Safe Remittance Pte Ltd", 430_000],
      ["Bez Impex Pte Ltd", 350_000],
      ["Atlantic Partners Asia (SG) Pte. Ltd.", 190_000],
      ["ATT Remit Pte Ltd", 140_000],
      ["OFX Singapore Pte. Limited", 120_000],
      ["Payoutt Frontier Pte. Ltd.", 90_000],
    ],
  },
  {
    date: "2026-12-30",
    slug: "mas-imposes-composition-penalties-on-3-financial-institutions-for-amlcft-breaches",
    title: /(?:three|3) financial institutions.*AML/i,
    penalties: [
      ["CIMB Bank Berhad, Singapore Branch", 2_200_000],
      ["CGS International Securities Singapore Pte. Ltd.", 1_900_000],
      ["Raffles Family Office Pte. Ltd.", 1_400_000],
    ],
    actions: [["Mr Lee Yen Hui Kendrick", "Reprimand", "MAS reprimanded the CEO for failing to ensure the firm's compliance with AML/CFT requirements."]],
  },
] as const;

export function isReviewedMasNotice(entry: {dateIssued: string; title: string}) {
  return notices.some(n => n.date === entry.dateIssued && n.title.test(entry.title));
}

export function reviewedMasRecords() {
  return notices.flatMap(n => {
    const url = base + n.slug;
    function row(firmIndividual: string, amount: number | null, breachType: string, summary: string) {
      return buildEuFineRecord({
        regulator: "MAS", regulatorFullName: "Monetary Authority of Singapore",
        countryCode: "SG", countryName: "Singapore", firmIndividual,
        firmCategory: firmIndividual.startsWith("Mr ") ? "Individual" : "Financial Institution",
        amount, currency: "SGD", dateIssued: n.date, breachType,
        breachCategories: [amount !== null || breachType === "Reprimand" ? "AML" : "LICENSING"],
        summary, finalNoticeUrl: url, sourceUrl: url,
        rawPayload: { source: "MAS enforcement actions", url, date: n.date, firmIndividual, amount, breachType },
      });
    }
    const results: DbReadyRecord[] = [];
    if ("penalties" in n) for (const [name, value] of n.penalties) {
      results.push(row(name, value, "AML/CFT composition penalty",
        `MAS imposed a composition penalty on ${name} for breaches of its AML/CFT requirements.`));
    }
    if ("actions" in n) for (const [name, type, summary] of n.actions) results.push(row(name, null, type, summary));
    return results;
  });
}

export function supplementMasFeed(live: DbReadyRecord[]) {
  // A replay of reviewed notices alone must never make a failed feed look current.
  // The full SGPC run on 1 January prepared 16 distinct records. Do not
  // let the supplement conceal a drop of more than a quarter in the live set.
  if (new Set(live.map(r => r.contentHash)).size < 12) {
    throw new Error("Too few distinct MAS press records to supplement safely");
  }
  const reviewed = reviewedMasRecords();
  if (live.some(r => reviewed.some(other => other.dateIssued === r.dateIssued &&
      other.firmIndividual.toLowerCase() === r.firmIndividual.toLowerCase()))) {
    throw new Error("MAS press item overlaps a reviewed decision. Reconcile the source before writing.");
  }
  return [...live, ...reviewed];
}
