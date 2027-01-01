import { buildEuFineRecord, type DbReadyRecord } from "../lib/euFineHelpers.js";

// Selected official releases only. No dates here represent a successful check
// of either regulator's archive. Use the publication date of each release.
const dssa = "https://ojk.go.id/en/berita-dan-kegiatan/siaran-pers/Documents/Pages/OJK-Sanctions-Three-Securities-Companies-and-Eight-Parties-Related-to-DSSA-Transactions/PR%20266%20OJK%20Sanctions%20Three%20Securities%20Companies%20and%20Eight%20Parties%20Related%20to%20DSSA%20Transactions.pdf";
const bca = "https://ojk.go.id/id/berita-dan-kegiatan/pengumuman/Documents/PENG-18-PM1-2026%20Sanksi%20Administratif%20danatau%20Tindakan%20Tertentu%20Terhadap%20PT%20BCA%20Sekuritas%20dan%20Pihak%20Terkait.pdf";
const fma = "https://www.fma.govt.nz/news/all-releases/media-releases/fidelity-life-admits-fair-dealing-breaches";

// The five fines reconcile to PR 266. The other six individuals received
// non-monetary sanctions. PENG-18 separately names two monetary recipients.
const fines = [
  [dssa, "PT Aldiracita Sekuritas Indonesia", 2_850_000_000, "Company"],
  [dssa, "PT Amantara Sekuritas Indonesia", 4_025_000_000, "Company"],
  [dssa, "Albertus Santoso", 500_000_000, "Director of PT Amantara Sekuritas Indonesia"],
  [dssa, "PT Waterfront Sekuritas Indonesia", 2_200_000_000, "Company"],
  [dssa, "Bambang Susanto", 500_000_000, "President Director of PT Waterfront Sekuritas Indonesia"],
  [bca, "PT BCA Sekuritas", 2_200_000_000, "Company"],
  [bca, "Imelda Arismunandar", 500_000_000, "Director of PT BCA Sekuritas"],
] as const;

export function decemberNotices(): DbReadyRecord[] {
  const records = fines.map(([url, firmIndividual, amount, firmCategory]) => {
    const reference = url === dssa ? "PR 266" : "PENG-18/PM.1/2026";
    const dateIssued = url === dssa ? "2026-12-23" : "2026-12-30";
    const subject = firmCategory === "Company" ? firmIndividual : `${firmIndividual} (${firmCategory})`;
    const context = url === dssa ? "the DSSA share transaction investigation" : "the PT BCA Sekuritas internal controls case";
    return buildEuFineRecord({
      regulator: "OJK", regulatorFullName: "Otoritas Jasa Keuangan (Indonesia Financial Services Authority)",
      countryCode: "ID", countryName: "Indonesia", firmIndividual, firmCategory, amount, currency: "IDR",
      dateIssued, breachType: "Administrative monetary sanction",
      breachCategories: ["MONETARY_PENALTY", "SYSTEMS_AND_CONTROLS"],
      summary: `OJK fined ${subject} IDR ${amount.toLocaleString("en-GB")} in ${context}.`,
      finalNoticeUrl: url, sourceUrl: url, rawPayload: { reference, url, firmIndividual, amount, dateIssued },
    });
  });
  // MR 2026-58 describes a filed case. Policy counts and remediation
  // are not penalties. A future court decision needs separate evidence.
  records.push(buildEuFineRecord({
    regulator: "FMANZ", regulatorFullName: "Financial Markets Authority",
    countryCode: "NZ", countryName: "New Zealand", firmIndividual: "Fidelity Life Assurance Company Limited",
    firmCategory: "Financial Entity", amount: null, currency: "NZD", dateIssued: "2026-12-17",
    breachType: "Civil proceedings concerning fair dealing", breachCategories: ["CLIENT_PROTECTION"],
    summary: "The FMA filed civil proceedings. Fidelity Life admitted fair dealing breaches over premiums and policy benefits. The release left the penalty for the High Court to decide.",
    sourceUrl: fma, finalNoticeUrl: fma, rawPayload: { reference: "MR 2026-58", url: fma, stage: "proceedings" },
  }));
  return records;
}

const party = (s: string) => s.toLowerCase().replace(/^(?:sdr[i]?|mr|ms)\.?\s+/, "").replace(/[^a-z0-9]+/g, "");

// When an archive becomes readable, give a matching listing the identity
// already used by the official release. Never introduce a row into the live
// results that the archive did not return. Refuse ambiguous matches.
export function reconcileDecemberNotices(records: DbReadyRecord[]) {
  const seen = new Set<string>();
  const reviewed = decemberNotices();
  return records.map((r) => {
    const same = reviewed.find((known) => known.regulator === r.regulator && known.dateIssued === r.dateIssued &&
      party(known.firmIndividual) === party(r.firmIndividual));
    if (!same) return r;
    if (same.amount !== r.amount || same.currency !== r.currency || seen.has(same.contentHash))
      throw Error(`Check December release against archive for ${r.firmIndividual} on ${r.dateIssued}`);
    seen.add(same.contentHash);
    return { ...r, contentHash: same.contentHash };
  });
}
