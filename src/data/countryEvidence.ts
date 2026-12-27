import { EU_HIGH_RISK_PENDING, EU_HIGH_RISK_LIST } from "./euHighRiskList.js";
import snapshot from "./countryEvidenceSnapshot.json" with { type: "json" };
import { getCountryByIso2 } from "./countries.js";

export type EvidenceId = keyof typeof snapshot.meta;
export type Citation = {
  id: string;
  title: string;
  finding: string;
  limitation: string;
  provider: string;
  url: string;
  checked: string;
  date: string | null;
  scored: false;
};

export const amendment = {
  date: EU_HIGH_RISK_PENDING.adoptedAt,
  additions: Array.from<string>(EU_HIGH_RISK_PENDING.added),
  removals: Array.from<string>(EU_HIGH_RISK_PENDING.removed),
  source: snapshot.meta.notice.url,
};
export const programmeNames = { ca: "Canada", au: "Australia", ch: "Switzerland", jp: "Japan" };
export const oecdUrl =
  "https://www.oecd.org/en/networks/global-forum-tax-transparency/resources/exchange-of-information-on-request-ratings.html";
export const oecdAttribution =
  "OECD (2026), Transparency and exchange of information on request, Global Forum peer reviews, 8 December 2026";
export const evidenceDate = Object.values(snapshot.meta)
  .map((x) => x.at.slice(0, 10))
  .sort()
  .pop()!;
export function lookup<T>(map: Record<string, T>, id: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(map, id) ? map[id] : undefined;
}
function ref(
  id: EvidenceId,
  title: string,
  provider: string,
  finding: string,
  limitation: string,
  date: string | null = null,
  url: string = snapshot.meta[id].url,
): Citation {
  return {
    id,
    title,
    provider,
    finding,
    limitation,
    date,
    checked: snapshot.meta[id].at.slice(0, 10),
    url,
    scored: false,
  };
}

const assessments = {
  GB: ["uk", "HM Treasury & Home Office", "2025", "Money laundering and terrorist financing"],
  US: ["us", "US Treasury", "2024", "Money laundering, terrorist financing and proliferation financing"],
  CA: ["canada", "Department of Finance Canada", "2025", "Money laundering and terrorist financing"],
  NZ: ["nz", "New Zealand Police FIU", "2024", "National risk assessment"],
  AU: ["australia", "AUSTRAC", "2024", "Money laundering"],
} as const;
// Cite the assessment period, not the upload date. Sector reports are
// deliberately not presented as national assessments.
const offshore = {
  VG: ["vg", "BVI FSC and FIA", "2022", "Money laundering risk assessment",
    "Section 1.5 identifies overseas fraud, corruption and tax evasion as key threats.",
    "The assessment describes exposure to foreign proceeds, not a domestic fraud rate."],
  KY: ["ky", "Cayman Islands Government", "2021", "National risk assessment",
    "Paragraph 96 reports that fraud accounted for around 21.4% of suspicious activity reports received since 2015.",
    "Historical reporting window in the March 2022 report. Suspicions are not proven offences."],
  BM: ["bm", "Bermuda NAMLC", "2024", "Money laundering and terrorist financing",
    "Chapter 6 rates fraud committed overseas as a high money laundering threat.",
    "The November 2025 report describes the origin of criminal proceeds, not fraud by residents."],
  JE: ["je", "Government of Jersey", "2023–2024", "National and sector assessments",
    "See the 2023 money laundering assessment and 2024 review of virtual asset service providers.",
    "The virtual asset review covers one sector, not every financial institution."],
  GG: ["gg", "Guernsey Financial Services Commission", "2023", "National risk assessment",
    "The second Bailiwick assessment covers money laundering, terrorist financing and proliferation financing.",
    "The 2024 workshop materials discuss the December 2023 assessment."],
  BS: ["bs", "Securities Commission of The Bahamas", "2025", "Corporate and trust services",
    "The sector review covers risks in corporate and trust services during 2025.",
    "This is a sector assessment, not a national rating."],
} as const;
export function regulatoryEvidence(input: string): Citation[] {
  const iso = input.toUpperCase();
  if (!getCountryByIso2(iso)) return [];
  const out: Citation[] = [];
  const local = lookup<(typeof offshore)[keyof typeof offshore]>(offshore, iso);
  if (local) {
    const [id, provider, year, title, finding, limitation] = local;
    out.push(ref(id, title, provider, finding, limitation, year));
  }
  const inForce = lookup<string>(EU_HIGH_RISK_LIST, iso);
  if (inForce)
    out.push(
      ref(
        "eu",
        "EU high-risk third country",
        "European Commission",
        "Listed for anti-money laundering purposes since " + inForce + ".",
        "Separate from the EU tax list. Check the applicable regulation before acting.",
        inForce,
      ),
    );
  const adding = amendment.additions.includes(iso);
  if (adding || amendment.removals.includes(iso)) {
    out.push(
      ref(
        "notice",
        "EU amendment announced",
        "European Commission",
        adding
          ? "Announced for addition to the EU anti-money laundering list."
          : "Announced for removal from the EU anti-money laundering list.",
        "The announcement is not an effective date. Check the Official Journal and the Commission’s current table.",
        amendment.date,
      ),
    );
  }
  const rule = lookup<string>(snapshot.fin, iso);
  if (rule)
    out.push(
      ref(
        "fin",
        "US special measures",
        "FinCEN",
        "Jurisdiction-level final rule dated " + rule + ".",
        iso === "MM"
          ? "Conditional relief was published in 2016. Read the exception alongside the rule."
          : "Check current scope and exceptions. Named institutions and proposals are not country-wide rules.",
        rule,
      ),
    );
  for (const id of Object.keys(programmeNames) as (keyof typeof programmeNames)[]) {
    if (snapshot.regimes[id].includes(iso))
      out.push(
        ref(
          id,
          programmeNames[id] + " · sanctions",
          { ca: "Global Affairs Canada", au: "DFAT", ch: "SECO", jp: "Ministry of Finance, Japan" }[id],
          "This jurisdiction appears in the authority’s sanctions material.",
          "Measures may target particular people, activities or territories. This does not establish a blanket ban.",
        ),
      );
  }
  const assessment = lookup<(typeof assessments)[keyof typeof assessments]>(assessments, iso);
  if (assessment) {
    const [id, provider, year, subject] = assessment;
    out.push(
      ref(
        id,
        "National risk assessment",
        provider,
        subject + " · " + year,
        "A national assessment reflects the period studied, not a live threat level.",
        year,
      ),
    );
  }
  if (iso === "PA") {
    const labels = [
      "Non-profit organisations and terrorist financing",
      "Non-financial businesses: money laundering assessment",
      "Beneficial ownership guide",
      "Legal entities and trusts",
      "Terrorist financing: updated chapter",
      "National financial crime strategy",
      "Tax offences: international comparison",
      "National money laundering and terrorist financing assessment",
    ];
    for (const i of [7, 1, 3, 4, 0, 2, 5, 6]) {
      const row = ref(
        "pa",
        "Panama · national publications",
        "CNBC Panama",
        labels[i],
        "Spanish publication. Check the period and sector covered in the document.",
        null,
        snapshot.reports[i],
      );
      out.push({ ...row, id: "pa-" + i });
    }
  }
  return out;
}
