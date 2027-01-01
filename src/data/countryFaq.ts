/**
 * Deterministic per-country FAQ generation for SEO (FAQPage schema + visible block).
 *
 * NO React/JSX imports here — this module is consumed by both the React app and the
 * pure-TS prerender script (`scripts/prerender-seo.ts`).
 *
 * Every answer is derived from the SAME `CountryView` the country page renders
 * (`buildCountryView()` in `countryView.ts`), so the JSON-LD FAQ and the visible FAQ
 * block cannot drift from the page or from each other. Google requires the answer text
 * in the FAQPage JSON-LD to match the visible answer verbatim — emitting both from this
 * single source guarantees that.
 */

import { minimumScoreSentence } from "./countryRiskMinimumScore.js";
import { buildSanctionsStatement } from "./countrySanctionsStatement.js";
import type { CountryView } from "./countryView.js";
import { countryRiskV3BandLabel } from "./countryRiskV3Presentation.js";
import { sanctionsTierLabel } from "./sanctionsStatus.js";
import { formatDate } from "./countryView.js";
import { FATF_LAST_PLENARY, FATF_NEXT_PLENARY } from "./fatfStatus.js";
import { CPI_YEAR, CPI_TOTAL } from "./cpiData.js";

export interface CountryFaq {
  question: string;
  answer: string;
}

/**
 * Build 4-5 deterministic question/answer pairs for a country, sourced entirely from
 * its `CountryView`. Same country always yields the same list.
 */
export function buildCountryFaqs(view: CountryView): CountryFaq[] {
  const { country, statusHeading, fatf, riskV3, cpi, decision } = view;
  const name = country.name;
  const faqs: CountryFaq[] = [];

  // 1. FATF grey list — from fatfStatus.
  faqs.push({
    question: `Is ${name} on the FATF grey list?`,
    answer: fatf
      ? fatf.listing === "increased-monitoring"
        ? `Yes. As of the ${formatDate(FATF_LAST_PLENARY)} FATF plenary, ${name} is on the FATF grey list (Jurisdictions Under Increased Monitoring). This is one AML indicator and does not by itself set ${name}'s overall country risk rating. The next FATF plenary review is scheduled for ${formatDate(FATF_NEXT_PLENARY)}.`
        : `No. ${name} is not on the FATF grey list. It is on the FATF black list (High-Risk Jurisdictions Subject to a Call for Action), a more severe listing, as of the ${formatDate(FATF_LAST_PLENARY)} plenary. The next FATF plenary review is scheduled for ${formatDate(FATF_NEXT_PLENARY)}.`
      : `No. ${name} is not on the FATF grey or black list as of the ${formatDate(FATF_LAST_PLENARY)} plenary. FATF listing is one AML indicator; absence from the list does not by itself make ${name} low risk. The next FATF plenary review is scheduled for ${formatDate(FATF_NEXT_PLENARY)}.`,
  });

  // 2. Sanctions — mind the coverage caveat (mirror the view's wording).
  faqs.push({
    question: `Is ${name} subject to sanctions?`,
    answer: sanctionsAnswer(view),
  });

  // 3. Country risk rating — score/band; honest wording when withheld.
  const riskMethodText = riskV3.pillars.icrg.score !== null
    ? "FATF listing and sanctions are shown as overlays; for this jurisdiction without eligible assessment grades, the labelled FATF listing status substitutes for the two missing FATF pillars."
    : "FATF listing and sanctions are shown separately and do not add points. Some restrictions set a minimum rating.";
  const minimumNote = minimumScoreSentence(riskV3);
  faqs.push({
    question: `What is ${name}'s country risk rating?`,
    answer: riskV3.score !== null && riskV3.band !== null
      ? `RegActions rates ${name} at ${riskV3.score.toFixed(1)}/10 (${countryRiskV3BandLabel(riskV3.band)} risk), where a higher score means higher country risk. A full rating under method ${riskV3.methodologyVersion} uses AML/CFT effectiveness, technical compliance, governance and political stability. ${riskMethodText}${minimumNote ? ` ${minimumNote}` : ""}${riskV3.status === "provisional" ? " Some information is unavailable, so the rating is provisional and cannot be lower than Moderate." : ""}${cpi ? ` Transparency International's ${CPI_YEAR} Corruption Perceptions Index scores ${name} ${cpi.score}/100 (rank #${cpi.rank} of ${CPI_TOTAL}) as context only.` : ""}`
      : `RegActions does not publish a headline country risk score for ${name}. No scored evidence is available, so missing information is not converted into a 0.0 or a lower-risk label.${cpi ? ` Transparency International's ${CPI_YEAR} Corruption Perceptions Index scores ${name} ${cpi.score}/100 (rank #${cpi.rank} of ${CPI_TOTAL}) as context only.` : ""}`,
  });

  // 4. Due diligence — from decision.treatment.
  faqs.push({
    question: `What due diligence applies to ${name}?`,
    answer: `${decision.treatment} ${decision.treatmentNote ?? "A lower country score alone does not reduce the checks."} Take account of ${name}'s ${statusHeading.toLowerCase() === "not currently listed" ? "FATF status" : `FATF ${statusHeading.toLowerCase()} status`}, governance and sanctions in your own risk assessment.`,
  });

  // 5. Enforcement — only when RegActions has coverage (keeps every answer factual).
  if (view.enforcement) {
    const enf = view.enforcement;
    faqs.push({
      question: `How much enforcement activity is tracked for ${name}?`,
      answer: `RegActions has live enforcement coverage from ${enf.regulatorCount} regulator${enf.regulatorCount === 1 ? "" : "s"} in ${name}. The current action total is loaded from the source-linked evidence view rather than this country-risk snapshot. Enforcement volume measures regulator activity, not country risk, so it is shown as evidence but never fed into the RegActions Country Risk Score.`,
    });
  }

  return faqs;
}

function sanctionsAnswer(view: CountryView): string {
  const stmt = buildSanctionsStatement({
    name: view.country.name,
    iso2: view.country.iso2,
    sanctions: view.sanctions,
    coverageComplete: view.sanctionsCoverageComplete,
  });
  const lead = stmt.regional ? "Partly. " : stmt.state === "none" ? "No. " : stmt.state === "incomplete" ? "" : stmt.state === "comprehensive" ? "Yes. " : "Partly. ";
  return [lead + stmt.headline, stmt.domestic, stmt.screening].filter(Boolean).join(" ");
}

/** FAQPage JSON-LD node from country FAQs (mirrors generateFaqSchema in faqData.ts). */
export function generateCountryFaqSchema(faqs: CountryFaq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
}
