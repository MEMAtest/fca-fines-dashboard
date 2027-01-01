/** Every source used on a country report, with what it is used for and how fresh it is. */
import { isEstimatedRating } from "../../data/countryRiskV3Presentation.js";
import { EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_LIST, EU_HIGH_RISK_SOURCE_URL } from "../../data/euHighRiskList.js";
import type { ChangeEvent, ChangeKind } from "../../data/countryChanges.js";
import { formatDate } from "../../data/countryView.js";
import type { HubModel } from "./model.js";

export type SourceUse = "score" | "treatment" | "context";
export const SOURCE_USE_LABEL: Record<SourceUse, string> = { score: "Score input", treatment: "Treatment", context: "Context only" };

export interface LibrarySource {
  id: string;
  title: string;
  publisher: string;
  /** What this source says about the country. */
  finding: string;
  about: string;
  use: SourceUse;
  /** Parts of the score it feeds. */
  pillars: string[];
  state: string;
  dates: Array<[string, string]>;
  url: string;
  limits?: string;
  changes: ChangeEvent[];
}

const STATE = { current: "Current", stale: "Out of date", "review-required": "Under review" } as Record<string, string>;
const day = (value: string | null | undefined) => (value ? formatDate(value) : null);

export function sourceLibrary(m: HubModel): LibrarySource[] {
  const { country, publicSurface, publicExplanation, regulatory, statusHeading, sanctionsStatement } = m;
  const scored = new Set(publicExplanation.pillars.filter((pillar) => pillar.score !== null).map((pillar) => pillar.key as string));
  const figure = (key: string) => publicExplanation.pillars.find((pillar) => pillar.key === key)?.score ?? null;
  const freshness = new Map(publicSurface.freshness.map((item) => [item.id, item]));
  const changes = (...kinds: ChangeKind[]) => publicSurface.changeHistory.filter((event) => kinds.includes(event.kind));
  const dated = (id: "fatf-list" | "fatf-assessment" | "governance" | "sanctions") => {
    const item = freshness.get(id)!;
    const rows: Array<[string, string | null]> = [
      ["Evaluation", day(item.assessmentDate)], ["Follow-up ratings", day(item.ratingsDate)],
      ["Data as of", day(item.underlyingDataEffectiveAt)], ["Our copy as at", day(item.verifiedAt)],
    ];
    return { state: STATE[item.sourceState] ?? "Not available", url: item.sourceUrl, dates: rows.filter((row): row is [string, string] => Boolean(row[1])) };
  };
  const body = !regulatory.fatfMember && regulatory.fsrbs[0] ? regulatory.fsrbs[0].code : null;
  const effectiveness = figure("effectiveness");
  const safeguards = figure("safeguards");
  const governance = figure("governance");
  const list: LibrarySource[] = [
    {
      id: "fatf-assessment", title: body ? `FATF and ${body} assessments` : "FATF assessments", publisher: body ? `FATF and ${body}` : "FATF",
      finding: effectiveness === null && safeguards === null ? "No full set of ratings is published."
        : `Effectiveness ${effectiveness === null ? "not available" : `${effectiveness.toFixed(1)}/10 risk`}, technical compliance ${safeguards === null ? "not available" : `${safeguards.toFixed(1)}/10 risk`}.`,
      about: "Mutual evaluation and follow-up ratings: how well money laundering controls work, and how closely the rules meet the FATF standard.",
      use: "score", pillars: ["effectiveness", "safeguards"].filter((key) => scored.has(key)), changes: changes("evaluation"), ...dated("fatf-assessment"),
    },
    {
      id: "governance", title: "World Bank governance indicators", publisher: "World Bank",
      finding: governance === null ? "No governance figures are published."
        : isEstimatedRating(m.riskV3) ? `No figures are published here. Governance and institutions ${governance.toFixed(1)}/10 risk is an estimate.`
        : `Governance and institutions ${governance.toFixed(1)}/10 risk.`,
      about: "Six measures of corruption control, rule of law, regulation, government, stability and accountability.",
      use: "score", pillars: ["governance", "stability"].filter(key => scored.has(key)), changes: [], ...dated("governance"),
    },
    {
      id: "fatf-list", title: "FATF grey and black lists", publisher: "FATF", finding: `${statusHeading}.`,
      about: "Countries under increased monitoring or a call for action, reviewed at each FATF plenary.",
      use: scored.has("icrg") ? "score" : "treatment", pillars: scored.has("icrg") ? ["icrg"] : [], changes: changes("fatf"), ...dated("fatf-list"),
    },
    {
      id: "sanctions", title: "International sanctions", publisher: "UN, UK, EU and US", finding: sanctionsStatement.headline,
      about: "Country-level sanctions programmes. People and companies still need to be screened by name.",
      use: "treatment", pillars: [], changes: changes("sanctions"), ...dated("sanctions"),
    },
  ];
  const euSince = EU_HIGH_RISK_LIST[country.iso2];
  if (euSince) {
    list.push({
      id: "eu-high-risk", title: "EU high-risk country list", publisher: "European Commission", finding: `Listed since ${formatDate(euSince)}.`,
      about: "Countries the EU says have weak controls against money laundering and terrorist financing. A listing sets a minimum score.",
      use: "treatment", pillars: [], state: "Current", url: EU_HIGH_RISK_SOURCE_URL, changes: changes("eu-aml"),
      dates: [["In force since", formatDate(euSince)], ["Our copy as at", formatDate(EU_HIGH_RISK_CHECKED_AT)]],
    });
  }
  const context: Record<string, { title: string; publisher: string; about: string; kinds: ChangeKind[] }> = {
    "beneficial-ownership-register": { title: "Beneficial ownership register", publisher: "Open Ownership", about: "Whether the country keeps a register of who owns its companies, and who may read it.", kinds: ["bo-register"] },
    "eu-tax-list": { title: "EU tax list", publisher: "Council of the EU", about: "Places the EU says do not cooperate on tax.", kinds: ["eu-tax-list"] },
    "egmont-fiu": { title: "Financial intelligence unit", publisher: "Egmont Group", about: "Whether the national unit that receives suspicious activity reports belongs to the global network.", kinds: ["fiu"] },
    "fatf-membership": { title: "FATF network membership", publisher: "FATF", about: "Direct FATF membership, or membership of a regional body that carries out its evaluations.", kinds: [] },
    "transparency-cpi": { title: "Corruption Perceptions Index", publisher: "Transparency International", about: "How corrupt the public sector is seen to be. 100 is very clean.", kinds: [] },
  };
  for (const [id, info] of Object.entries(context)) {
    const signal = publicSurface.contextualSignals.find((item) => item.id === id);
    if (!signal) continue;
    const rows: Array<[string, string | null]> = [["Data as of", day(signal.effectiveAt)], ["Our copy as at", day(signal.retrievedAt)]];
    list.push({
      id, title: info.title, publisher: info.publisher, about: info.about, finding: `${signal.value}.`, use: "context", pillars: [],
      state: signal.state === "unavailable" ? "No entry for this country" : "Current", url: signal.sourceUrl,
      dates: rows.filter((row): row is [string, string] => Boolean(row[1])), limits: signal.whyContextOnly, changes: info.kinds.length ? changes(...info.kinds) : [],
    });
  }
  return list;
}

export function searchSources(list: LibrarySource[], term: string, use: SourceUse | "all"): LibrarySource[] {
  const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((item) => (use === "all" || item.use === use)
    && words.every((word) => `${item.title} ${item.publisher} ${item.finding} ${item.about}`.toLowerCase().includes(word)));
}
