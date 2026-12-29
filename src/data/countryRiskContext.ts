/**
 * Country-risk contextual evidence (research foundation, never a score input).
 *
 * This module deliberately separates a useful evidence catalogue from the
 * country-risk composite.  A factor is either backed by a checked-in,
 * provenance-bearing source or is returned as unavailable.  Unavailable is
 * not a risk value and must not be rendered as zero, low risk, or a failure.
 *
 * Treaty participation and control grades describe commitments, not prevalence.
 */

import { CONFLICT_LIMITS, CONFLICT_RULE, getConflictExposure, UCDP_CITATION, UCDP_SOURCE_URL } from "./conflictExposure.js";
import { cafcSource } from "./cafcReports.js";
import {
  CRIME_EXPOSURE_CHECKED_AT,
  CRIME_EXPOSURE_LIMITS,
  CRIME_EXPOSURE_RULE,
  FBI_SOURCE_URL,
  getCrimeExposure,
  WCI_SOURCE_URL,
  WCI_SURVEY_YEAR,
} from "./crimeExposure.js";
import { COUNTRIES, getCountryByIso2, type Country } from "./countries.js";
import { regulatoryEvidence, evidenceDate, type Citation } from "./countryEvidence.js";
import { financialCrimeFacts, policeReport } from "./financialCrimeFacts.js";
import {
  beneficialOwnershipRegisterRisk,
  type BoRegisterEvidence,
} from "./beneficialOwnershipRegisters.js";
import {
  BO_REGISTER_LICENCE,
  BO_REGISTER_RETRIEVED_AT,
  BO_REGISTER_SOURCE,
} from "./beneficialOwnershipRegisterData.js";
import {
  EU_TAX_LIST_REVIEWED,
  EU_TAX_LIST_RETRIEVED,
  EU_TAX_LIST_SOURCE_URL,
  EU_TAX_COMMITMENTS,
  isEuTaxListed,
} from "./euTaxList.js";
import { GOVERNANCE_LICENCE, GOVERNANCE_SOURCE } from "./governanceData.js";
import { getCurrentGovernanceDimensions, governanceSourceFor, WGI_2025 } from "./governanceV4.js";

export const COUNTRY_RISK_CONTEXT_SCHEMA_VERSION = "1.2.0" as const;
export const COUNTRY_RISK_CONTEXT_AS_OF = evidenceDate > WGI_2025.retrievedAt ? evidenceDate : WGI_2025.retrievedAt;

export type CountryRiskContextFactor =
  | "organised-crime"
  | "fraud-cybercrime"
  | "terrorism-proliferation"
  | "trafficking"
  | "financial-secrecy-offshore"
  | "tax-cooperation"
  | "political-stability-conflict"
  | "beneficial-ownership";

export type CountryRiskContextAvailability = "available" | "unavailable";
export type CountryRiskContextValueKind = "categorical" | "percentile" | "score" | "register";

export interface CountryRiskContextSource {
  provider: string;
  url: string;
  licence: string | null;
  effectiveAt: string;
  retrievedAt: string | null;
}

export interface CountryRiskContextSourceCandidate {
  provider: string;
  url: string;
  licence: string | null;
  purpose: string;
  reviewStatus: "candidate-not-ingested" | "checked-in-snapshot";
}

export interface CountryRiskContextEvidence {
  factor: CountryRiskContextFactor;
  label: string;
  availability: CountryRiskContextAvailability;
  /** A context value is never a headline country-risk score. */
  scored: false;
  value: {
    kind: CountryRiskContextValueKind;
    label: string;
    raw: number | string | null;
    direction?: "higher-is-better" | "descriptive";
  } | null;
  source: CountryRiskContextSource | null;
  /** Candidate sources are a research contract, never evidence by themselves. */
  sourceCandidates: CountryRiskContextSourceCandidate[];
  interpretation: string;
  limitation: string;
}

export interface CountryRiskContextCountry {
  schemaVersion: typeof COUNTRY_RISK_CONTEXT_SCHEMA_VERSION;
  asOf: typeof COUNTRY_RISK_CONTEXT_AS_OF;
  country: Pick<Country, "iso2" | "iso3" | "name" | "region" | "subregion">;
  factors: CountryRiskContextEvidence[];
  publications: Citation[];
}

const FACTOR_META: Record<CountryRiskContextFactor, { label: string; interpretation: string; limitation: string }> = {
  "organised-crime": {
    label: "Organised crime",
    interpretation: "Threat-context evidence is reserved for a reviewed, country-comparable official dataset.",
    limitation: "No reviewed country-level organised-crime dataset is currently checked in; no risk value is inferred.",
  },
  "fraud-cybercrime": {
    label: "Fraud and cybercrime",
    interpretation: CRIME_EXPOSURE_RULE,
    limitation: CRIME_EXPOSURE_LIMITS,
  },
  "terrorism-proliferation": {
    label: "Terrorism and proliferation financing",
    interpretation: "FATF treatment status is shown separately; it is not silently repurposed as a terrorism or proliferation score.",
    limitation: "No reviewed country-comparable terrorism/proliferation threat dataset is currently checked in; FATF listing status remains a separate overlay.",
  },
  trafficking: {
    label: "Trafficking",
    interpretation: "Threat-context evidence is reserved for a reviewed, country-comparable official dataset.",
    limitation: "No reviewed country-level trafficking dataset is currently checked in; no risk value is inferred.",
  },
  "financial-secrecy-offshore": {
    label: "Financial secrecy and offshore exposure",
    interpretation: "Offshore classification is not treated as a finding of secrecy or misconduct.",
    limitation: "No reviewed, licence-clean financial-secrecy index is currently checked in; jurisdiction type alone is not used as a proxy.",
  },
  "tax-cooperation": {
    label: "Tax cooperation",
    interpretation: "Annex I identifies non-cooperative tax jurisdictions. Annex II tracks outstanding commitments separately.",
    limitation: "Annex I is a political/legal tax-cooperation list, not a general AML, corruption, or country-risk score.",
  },
  "political-stability-conflict": {
    label: "Political stability and conflict",
    interpretation: `A higher World Bank score indicates greater perceived political stability. It already contributes to the governance pillar and is not counted twice. ${CONFLICT_RULE}`,
    limitation: `WGI is an institutional perception indicator, not a prediction of future violence. ${CONFLICT_LIMITS}`,
  },
  "beneficial-ownership": {
    label: "Beneficial ownership",
    interpretation: "Open Ownership register availability and access describe operational transparency for due diligence.",
    limitation: "The Open Ownership map is a live-register snapshot and absence means no register was identified in that snapshot, not that no register exists.",
  },
};

const SOURCE_CANDIDATES: Record<CountryRiskContextFactor, CountryRiskContextSourceCandidate[]> = {
  "organised-crime": [{ provider: "United Nations Office on Drugs and Crime", url: "https://dataunodc.un.org/", licence: null, purpose: "Official administrative data on crime and illicit flows; prevalence must not be inferred from detection counts.", reviewStatus: "candidate-not-ingested" }],
  "fraud-cybercrime": [{ provider: "World Cybercrime Index (Bruce and others, PLOS ONE 2024)", url: WCI_SOURCE_URL, licence: "CC BY 4.0", purpose: "Expert survey of where cybercrime is based.", reviewStatus: "checked-in-snapshot" }, { provider: "FBI Internet Crime Complaint Center", url: FBI_SOURCE_URL, licence: null, purpose: "Top ten overseas destinations of fraudulent wire payments reported in 2025.", reviewStatus: "checked-in-snapshot" }, { provider: "International Telecommunication Union", url: "https://www.itu.int/en/ITU-D/Cybersecurity/Pages/global-cybersecurity-index.aspx", licence: null, purpose: "Official cyber-capacity context; tiers are not a fraud-loss or country-risk score.", reviewStatus: "candidate-not-ingested" }],
  "terrorism-proliferation": [{ provider: "Financial Action Task Force", url: "https://www.fatf-gafi.org/en/publications/mutualevaluations.html", licence: null, purpose: "Official mutual-evaluation methodology and ML/TF/PF assessment context; listing status remains a separate overlay.", reviewStatus: "candidate-not-ingested" }],
  trafficking: [{ provider: "United Nations Office on Drugs and Crime", url: "https://dataunodc.un.org/", licence: null, purpose: "Official detected/reported trafficking records; detection capacity means absence is not prevalence.", reviewStatus: "candidate-not-ingested" }],
  "financial-secrecy-offshore": [{ provider: "OECD Global Forum on Transparency and Exchange of Information for Tax Purposes", url: "https://www.oecd.org/tax/transparency/", licence: null, purpose: "Official tax-transparency peer-review context; not a universal financial-secrecy score.", reviewStatus: "candidate-not-ingested" }],
  "tax-cooperation": [{ provider: "Council of the European Union", url: EU_TAX_LIST_SOURCE_URL, licence: null, purpose: "Official Annex I tax-cooperation status.", reviewStatus: "checked-in-snapshot" }, { provider: "OECD Global Forum on Transparency and Exchange of Information for Tax Purposes", url: "https://www.oecd.org/tax/transparency/", licence: null, purpose: "Official peer-review context for tax transparency.", reviewStatus: "candidate-not-ingested" }],
  "political-stability-conflict": [{ provider: "World Bank Worldwide Governance Indicators", url: GOVERNANCE_SOURCE, licence: GOVERNANCE_LICENCE, purpose: "Official political stability score.", reviewStatus: "checked-in-snapshot" }, { provider: UCDP_CITATION, url: UCDP_SOURCE_URL, licence: "CC BY 4.0", purpose: "Best estimate of people killed in organised violence, by country and year.", reviewStatus: "checked-in-snapshot" }],
  "beneficial-ownership": [{ provider: "Open Ownership", url: BO_REGISTER_SOURCE, licence: BO_REGISTER_LICENCE, purpose: "Open Ownership register/access map.", reviewStatus: "checked-in-snapshot" }],
};

const FACTORS = Object.keys(FACTOR_META) as CountryRiskContextFactor[];

function unavailable(factor: CountryRiskContextFactor): CountryRiskContextEvidence {
  const meta = FACTOR_META[factor];
  return {
    factor,
    label: meta.label,
    availability: "unavailable",
    scored: false,
    value: null,
    source: null,
    sourceCandidates: SOURCE_CANDIDATES[factor],
    interpretation: meta.interpretation,
    limitation: meta.limitation,
  };
}

function wgiSource(iso2: string): CountryRiskContextSource {
  const source = governanceSourceFor(iso2);
  return {
    provider: "World Bank Worldwide Governance Indicators",
    url: source.sourceUrl,
    licence: GOVERNANCE_LICENCE,
    effectiveAt: source.vintage,
    retrievedAt: source.retrievedAt,
  };
}

function contextForFactor(iso2: string, factor: CountryRiskContextFactor): CountryRiskContextEvidence {
  const meta = FACTOR_META[factor];
  if (factor === "tax-cooperation") {
    const listed = isEuTaxListed(iso2);
    return {
      factor,
      label: meta.label,
      availability: "available",
      scored: false,
      value: { kind: "categorical", label: listed ? "EU Annex I listed" : EU_TAX_COMMITMENTS.has(iso2) ? "EU Annex II · commitments outstanding, not listed in Annex I" : "Not listed in EU Annex I", raw: listed ? "listed" : EU_TAX_COMMITMENTS.has(iso2) ? "commitments" : "not-listed", direction: "descriptive" },
      source: { provider: "Council of the European Union", url: EU_TAX_LIST_SOURCE_URL, licence: null, effectiveAt: EU_TAX_LIST_REVIEWED, retrievedAt: EU_TAX_LIST_RETRIEVED },
      sourceCandidates: SOURCE_CANDIDATES[factor],
      interpretation: meta.interpretation,
      limitation: meta.limitation,
    };
  }
  if (factor === "fraud-cybercrime") {
    const exposure = getCrimeExposure(iso2);
    if (exposure.level === "not-rated") {
      return { ...unavailable(factor), limitation: [exposure.basis, ...exposure.facts.map((fact) => `${fact}.`)].join(" ") };
    }
    return {
      factor,
      label: meta.label,
      availability: "available",
      scored: false,
      value: { kind: "categorical", label: `${exposure.label} crime exposure: ${exposure.facts.join("; ")}`, raw: exposure.level, direction: "descriptive" },
      source: { provider: exposure.facts.some((fact) => fact.includes("FBI")) ? "World Cybercrime Index (Bruce and others, PLOS ONE 2024); FBI Internet Crime Report 2025" : "World Cybercrime Index (Bruce and others, PLOS ONE 2024)", url: WCI_SOURCE_URL, licence: "CC BY 4.0 (World Cybercrime Index)", effectiveAt: String(WCI_SURVEY_YEAR), retrievedAt: CRIME_EXPOSURE_CHECKED_AT },
      sourceCandidates: SOURCE_CANDIDATES[factor],
      interpretation: meta.interpretation,
      limitation: meta.limitation,
    };
  }
  if (factor === "political-stability-conflict") {
    const dimensions = getCurrentGovernanceDimensions(iso2);
    const conflict = getConflictExposure(iso2);
    if (dimensions?.pv === undefined) return unavailable(factor);
    return {
      factor,
      label: meta.label,
      availability: "available",
      scored: false,
      value: { kind: "score", label: `${dimensions.pv.toFixed(1)}/100 for political stability${conflict.level === "not-covered" ? "" : `; ${conflict.label.toLowerCase()} conflict (UCDP): ${conflict.facts.join("; ")}`}`, raw: dimensions.pv, direction: "higher-is-better" },
      source: wgiSource(iso2),
      sourceCandidates: SOURCE_CANDIDATES[factor],
      interpretation: meta.interpretation,
      limitation: meta.limitation,
    };
  }
  if (factor === "beneficial-ownership") {
    const register: BoRegisterEvidence = beneficialOwnershipRegisterRisk(iso2);
    // `unrecorded` is still evidence of an identified register with unknown
    // access. It is available as evidence but intentionally has no numeric
    // value in this context contract.
    const available = register.tier !== "none-identified" || register.registers.length > 0;
    return {
      factor,
      label: meta.label,
      availability: available ? "available" : "unavailable",
      scored: false,
      value: available ? { kind: "register", label: register.label, raw: register.tier, direction: "descriptive" } : null,
      source: available ? { provider: "Open Ownership", url: BO_REGISTER_SOURCE, licence: BO_REGISTER_LICENCE, effectiveAt: BO_REGISTER_RETRIEVED_AT, retrievedAt: BO_REGISTER_RETRIEVED_AT } : null,
      sourceCandidates: SOURCE_CANDIDATES[factor],
      interpretation: meta.interpretation,
      limitation: meta.limitation,
    };
  }
  return unavailable(factor);
}

export function listCountryRiskContextFactors(): readonly CountryRiskContextFactor[] {
  return FACTORS;
}

export function buildCountryRiskContext(iso2: string): CountryRiskContextCountry | null {
  const country = getCountryByIso2(iso2);
  if (!country) return null;
  const code = country.iso2.toUpperCase();
  const facts = financialCrimeFacts(code);
  const recorded = policeReport(code);
  const police = recorded?.citation;
  const fraud = contextForFactor(code, "fraud-cybercrime");
  const usePolice = fraud.availability === "unavailable" && recorded?.includesFraudOrCyber;
  const additional = facts["fraud-cybercrime"] ?? [];
  // A source can inform a reader without supporting an exposure rating.
  const primary = fraud.availability === "available" ? undefined :
    usePolice ? police : additional.find(item => ["ic3","findex","fraud-notice","cafc"].includes(item.id));
  return {
    schemaVersion: COUNTRY_RISK_CONTEXT_SCHEMA_VERSION,
    asOf: COUNTRY_RISK_CONTEXT_AS_OF,
    country: { iso2: country.iso2, iso3: country.iso3, name: country.name, region: country.region, subregion: country.subregion },
    publications: [...regulatoryEvidence(code), ...(police && !usePolice ? [police] : []), ...additional.filter(item => item !== primary)],
    factors: FACTORS.map((factor):CountryRiskContextEvidence => {
      if(factor==="fraud-cybercrime" && !primary) return fraud;
      const item=factor==="fraud-cybercrime" ? primary : facts[factor]?.[0];
      if(!item || !item.date) return contextForFactor(code,factor);
      return {
        factor,label:item.title,availability:"available",scored:false,
        value:{kind:"categorical",label:item.finding,raw:item.finding,direction:"descriptive"},
        source:{provider:item.provider,url:item.url,effectiveAt:item.date,retrievedAt:item.checked,
          licence:item.id==="cafc"?cafcSource.licence:item.id==="singapore"?"Singapore Open Data Licence v1.0":item.id==="findex"?"CC BY 4.0":item.id==="panamaFraud"?"CC BY":item.id==="estat"?"Eurostat reuse policy · attribution required":item.id==="eoir"?"OECD data terms · attribution required":null},
        sourceCandidates:[...SOURCE_CANDIDATES[factor].filter(c=>c.url!==item.url),
          {provider:item.provider,url:item.url,licence:item.id==="cafc"?cafcSource.licence:null,purpose:item.title,reviewStatus:"checked-in-snapshot"}],
        interpretation:item.title,limitation:item.limitation,
      };
    }),
  };
}

export function listCountryRiskContexts(): CountryRiskContextCountry[] {
  return COUNTRIES.map((country) => buildCountryRiskContext(country.iso2)).filter((value): value is CountryRiskContextCountry => value !== null);
}
