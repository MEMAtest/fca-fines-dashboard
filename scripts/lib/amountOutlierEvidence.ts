import type { OutlierRow } from "./amountOutliers.js";

// Issue 452. Evidence for review, NOT an allowlist. The GBP figures are the
// platform's fixed comparison amounts, not historical exchange rates.
type Evidence = Pick<OutlierRow, "regulator" | "date_issued" | "firm_individual" | "currency" | "amount_original" | "amount_gbp" | "notice_url">;
const evidence = new Map<string, Evidence>([
  // FI refs 18-21044 and 19-7504, decision p.1 §2.
  ["9815762a-b720-4f93-8133-5ea9fe3843fd", {
    regulator: "FISE", date_issued: "2020-03-19", firm_individual: "Swedbank",
    currency: "SEK", amount_original: 4_000_000_000, amount_gbp: 320_000_000,
    notice_url: "https://www.fi.se/contentassets/fd722f1e092b42c98910914969812a26/swedbank-beslut-2020-03-19-eng.pdf",
  }],
  // FI ref 19-8698, Skandinaviska Enskilda Banken AB decision p.1 §2.
  ["60e10503-c432-4d55-9be4-897e74fa7f95", {
    regulator: "FISE", date_issued: "2020-06-25", firm_individual: "SEB",
    currency: "SEK", amount_original: 1_000_000_000, amount_gbp: 80_000_000,
    notice_url: "https://www.fi.se/contentassets/01b17736b6d44d729350cdc6a5d0fa81/beslut-seb-2020-06-25-hela-eng.pdf",
  }],
  // Finanstilsynet: accepted 22 January; publication date used by the register.
  ["f39c9541-6dd0-4554-b635-7977d3179231", {
    regulator: "FTDK", date_issued: "2026-01-23", firm_individual: "SAXO BANK A/S",
    currency: "DKK", amount_original: 313_000_000, amount_gbp: 35_682_000,
    notice_url: "https://www.finanstilsynet.dk/tilsyn/inspektionsredegoerelser-og-afgoerelser/2026/jan/administrativt-boedeforelaeg-til-saxo-bank-as",
  }],
]);

export function maximumReview(row: OutlierRow): "untracked" | "pending" | "approved" | "drift" {
  const expected = evidence.get(row.id);
  if (!expected) return "untracked";
  if (row.review_status !== "approved" || row.requires_amount_review) return "pending";
  if (!row.review_attributed || row.review_evidence_url !== expected.notice_url) return "drift";
  return (Object.keys(expected) as (keyof Evidence)[]).every(key => row[key] === expected[key])
    ? "approved" : "drift";
}
