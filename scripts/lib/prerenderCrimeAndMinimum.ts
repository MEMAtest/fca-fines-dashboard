/** Search-engine copies of the crime-exposure and conflict sections and the minimum-score rule. */
import { CONFLICT_LIMITS, CONFLICT_RULE, getConflictExposure, UCDP_CITATION, UCDP_SOURCE_URL } from "../../src/data/conflictExposure.js";
import {
  CRIME_EXPOSURE_LIMITS, CRIME_EXPOSURE_RULE, FBI_SOURCE_URL, FBI_YEAR, getCrimeExposure, WCI_SOURCE_URL,
} from "../../src/data/crimeExposure.js";
import { EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM, EU_HIGH_RISK_MINIMUM } from "../../src/data/countryRiskMinimumScore.js";
import { EU_HIGH_RISK_SOURCE_URL } from "../../src/data/euHighRiskList.js";

const SOURCES = `Sources: <a href="${WCI_SOURCE_URL}" rel="noopener">World Cybercrime Index</a> (Bruce and others, PLOS ONE 2024, CC BY 4.0) and the <a href="${FBI_SOURCE_URL}" rel="noopener">FBI Internet Crime Report ${FBI_YEAR}</a>. The High and Medium ratings are ours.`;

const CONFLICT_SOURCE = `Source: <a href="${UCDP_SOURCE_URL}" rel="noopener">${UCDP_CITATION}</a>, CC BY 4.0. The ratings are ours.`;

export function renderConflict(iso2: string): string {
  const conflict = getConflictExposure(iso2);
  const facts = conflict.facts.length ? `<ul>${conflict.facts.map((fact) => `<li>${fact}</li>`).join("")}</ul>` : "";
  return `<h2>Conflict: ${conflict.label}</h2><p>${conflict.basis} This is separate from the risk score and does not change it.</p>${facts}<p>${CONFLICT_SOURCE}</p>`;
}

export function renderCrimeExposure(iso2: string): string {
  const exposure = getCrimeExposure(iso2);
  const facts = exposure.facts.length ? `<ul>${exposure.facts.map((fact) => `<li>${fact}</li>`).join("")}</ul>` : "";
  return `<h2>Crime exposure: ${exposure.label}</h2><p>${exposure.basis} This is separate from the risk score and does not change it.</p>${facts}<p>${SOURCES}</p>`;
}

export function renderMinimumAndCrimeMethodology(): string {
  return `<h2>When the score has a minimum</h2><p>A country on the <a href="${EU_HIGH_RISK_SOURCE_URL}" rel="noopener">EU high-risk list</a> scores at least ${EU_HIGH_RISK_MINIMUM.toFixed(1)}. If the US, UK and EU have also all put broad sanctions on it, it scores at least ${EU_HIGH_RISK_AND_BROAD_SANCTIONS_MINIMUM.toFixed(1)}. Certain financial restrictions also set a minimum. For complete ratings, broad transfer restrictions can set 5.0. Restrictions in at least two systems on reserves or specified banks set 7.0. If both categories independently meet the test, the minimum is 8.0. A country under increased FATF monitoring scores at least 5.0. One subject to a FATF call for action scores at least 8.0. Only the highest applies, and a FATF listing never lowers a rating. These are our rules, not legal thresholds.</p><h2>Crime exposure</h2><p>Crime exposure is a separate rating beside the score. It never changes the score. ${CRIME_EXPOSURE_RULE} ${CRIME_EXPOSURE_LIMITS}</p><p>${SOURCES}</p><h2>Conflict</h2><p>Conflict is a separate rating beside the score. It never changes the score. ${CONFLICT_RULE} ${CONFLICT_LIMITS}</p><p>${CONFLICT_SOURCE}</p>`;
}
