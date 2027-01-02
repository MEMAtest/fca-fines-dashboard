import { getCurrentFatfAssessment } from "../../data/fatfAssessmentV4.js";
import { getGovernanceVintage } from "../../data/governanceV4.js";
import { indicatorsFor, type Indicator, type Rating } from "./indicators.js";
import type { HubModel } from "./model.js";

export interface PillarReasonItem {
  label: string;
  value: string;
  tone?: "high" | "some" | "low";
  note?: string;
}

export interface PillarReason {
  summary: string;
  meaning: string;
  itemsHeading?: string;
  items: PillarReasonItem[];
  extraNote?: string;
  meta: string;
  actionLabel: string;
}

type PillarEntry = HubModel["publicExplanation"]["pillars"][number];
type Tone = "high" | "some" | "low";

const ratingTone = (risk: number | null): Tone | undefined =>
  risk === null ? undefined : risk >= 5 ? "high" : risk >= 3 ? "some" : "low";

const bandWord = (risk: number | null): string =>
  risk === null ? "Not rated" : risk >= 5 ? "Weak" : risk >= 3 ? "Mixed" : "Strong";

const governanceBandWord = (risk: number | null): string =>
  risk === null ? "Not rated" : risk >= 7 ? "Very high" : risk >= 5 ? "High" : risk >= 3 ? "Moderate" : "Lower";

/** Plain-English explanation of what each FATF Immediate Outcome means when weak or moderate. */
const OUTCOME_MEANING: Record<string, { low: string; moderate: string }> = {
  IO1: {
    low: "Authorities do not maintain a reliable, shared picture of national money laundering threats or coordinate responses well.",
    moderate: "National financial crime risks are partly understood, but coordination across agencies remains uneven.",
  },
  IO2: {
    low: "Cross-border law enforcement cooperation and mutual legal assistance are slow or rarely deliver timely results.",
    moderate: "International cooperation functions, but cross-border requests and intelligence sharing face delays.",
  },
  IO3: {
    low: "Local regulators rarely detect AML failings through inspections or impose sanctions that deter poor controls.",
    moderate: "Supervisory inspections take place, but enforcement consistency across banks and non-bank firms remains uneven.",
  },
  IO4: {
    low: "Banks, payment firms and service providers apply weak customer checks and rarely spot or escalate suspicious activity.",
    moderate: "Core customer checks are in place at larger banks, but ongoing monitoring and non-bank controls still have gaps.",
  },
  IO5: {
    low: "Real beneficial owners of companies and trusts are hard to verify reliably, leaving shell structures exposed to misuse.",
    moderate: "Ownership records exist, but verifying complex or offshore corporate layers remains inconsistent in practice.",
  },
  IO6: {
    low: "Suspicious activity reports are under-used by authorities and rarely feed into active financial crime investigations.",
    moderate: "Financial intelligence is collected, but non-bank reporting quality and investigative follow-through are uneven.",
  },
  IO7: {
    low: "Money laundering is rarely investigated or prosecuted in line with the country's actual financial crime risk.",
    moderate: "Some laundering cases are pursued, but complex cross-border or third-party laundering rarely reaches conviction.",
  },
  IO8: {
    low: "Criminal proceeds and laundered assets are seldom frozen or confiscated, leaving weak financial deterrence.",
    moderate: "Asset recovery occurs in some cases, but confiscation volumes lag the scale of financial crime threats.",
  },
  IO9: {
    low: "Terrorist financing offences are rarely investigated or prosecuted effectively.",
    moderate: "Terrorist financing investigative capacity exists, though practical outcomes remain limited.",
  },
  IO10: {
    low: "Authorities struggle to freeze terrorist assets promptly or protect vulnerable non-profit channels from abuse.",
    moderate: "Targeted terrorist asset-freezing mechanisms exist, but implementation speed and oversight have gaps.",
  },
  IO11: {
    low: "Sanctions against weapons-proliferation financing are rarely enforced or monitored in practice.",
    moderate: "Proliferation financing controls exist on paper, but supervisory monitoring and enforcement remain partial.",
  },
};

/** Plain-English summary for each of the 4 grouped FATF effectiveness areas. */
const OUTCOME_GROUP_MEANING: Record<string, { weak: string; mixed: string; strong: string }> = {
  "Policy and cooperation": {
    weak: "Authorities struggle to coordinate around national financial crime threats and respond slowly to cross-border requests.",
    mixed: "National risk coordination and cross-border cooperation work in part, but intelligence sharing still faces delays.",
    strong: "Authorities maintain a clear national risk picture and cooperate effectively with foreign counterparts.",
  },
  "Supervision, prevention and ownership": {
    weak: "Local regulators rarely catch AML failings in inspections, and real company or trust ownership is hard to verify reliably.",
    mixed: "Some financial firms apply standard checks, but regulatory oversight and beneficial ownership verification remain uneven.",
    strong: "Supervisors inspect firms actively, preventive controls work well, and real company owners can be verified.",
  },
  "Detecting and pursuing laundering": {
    weak: "Suspicious reports rarely lead to investigations, prosecutions or seized criminal assets, leaving weak local deterrence.",
    mixed: "Financial intelligence supports some cases, but prosecutions and asset confiscation still trail national risk levels.",
    strong: "Suspicious reports actively drive investigations, prosecutions and meaningful recovery of criminal assets.",
  },
  "Terrorist and proliferation financing": {
    weak: "Authorities show limited practical ability to freeze assets or enforce targeted terrorist and proliferation sanctions.",
    mixed: "Sanctions and counter-terrorist financing controls operate unevenly, with gaps in timely asset freezes.",
    strong: "Authorities enforce targeted financial sanctions promptly and investigate terrorist financing risks effectively.",
  },
};

/** Plain-English explanation of what each FATF Recommendation (R1 to R40) governs in written law. */
const RECOMMENDATION_MEANING: Record<string, string> = {
  R1: "Legal duty for authorities and firms to assess money laundering risks and match controls to those risks",
  R2: "Statutory framework for national agencies to coordinate AML policy and share information",
  R3: "Criminal law definition and scope of the money laundering offence",
  R4: "Legal powers for authorities to freeze, seize and confiscate criminal proceeds",
  R5: "Criminal law rules covering terrorist financing offences",
  R6: "Legal rules to freeze assets without delay under UN terrorism sanctions",
  R7: "Legal rules to freeze assets without delay under UN weapons-proliferation sanctions",
  R8: "Risk-based legal safeguards protecting non-profit organisations from terrorist abuse",
  R9: "Ensuring bank secrecy laws do not block AML checks or supervisory access",
  R10: "Mandatory customer identity and due diligence rules before and during a relationship",
  R11: "Statutory obligation to retain customer and transaction records for at least five years",
  R12: "Mandatory enhanced checks on Politically Exposed Persons (PEPs) and their source of wealth",
  R13: "Enhanced due diligence and controls required for cross-border correspondent banking",
  R14: "Licensing, registration and AML oversight rules for money and value transfer services",
  R15: "AML licensing, supervision and Travel Rule laws for crypto and virtual asset firms",
  R16: "Wire transfer transparency rules requiring sender and recipient details on payments",
  R17: "Legal conditions for relying on third parties to perform customer identity checks",
  R18: "Requirements for group-wide AML programmes, compliance officers and internal audits",
  R19: "Statutory duty to apply enhanced checks when dealing with higher-risk countries",
  R20: "Mandatory legal duty to report suspicious transactions promptly to the Financial Intelligence Unit",
  R21: "Legal protection for staff filing suspicious reports and strict rules against tipping off customers",
  R22: "Customer check duties for non-financial gatekeepers such as lawyers, accountants, casinos and real estate agents",
  R23: "Suspicious reporting and internal control duties for non-financial gatekeepers",
  R24: "Laws ensuring accurate, up-to-date beneficial ownership information for companies",
  R25: "Laws ensuring transparent beneficial ownership records for trusts and legal arrangements",
  R26: "Statutory licensing, fit-and-proper tests and AML supervision for financial institutions",
  R27: "Legal powers for financial supervisors to inspect firms, compel records and sanction breaches",
  R28: "AML supervision and enforcement powers covering lawyers, accountants, trust providers and dealers",
  R29: "Legal independence, powers and analytical mandate of the national Financial Intelligence Unit",
  R30: "Designation and remit of law enforcement agencies to investigate financial crime",
  R31: "Investigative powers allowing authorities to compel bank records and trace assets",
  R32: "Border declaration and seizure rules for cross-border physical cash couriers",
  R33: "Duty to maintain comprehensive national AML enforcement and reporting statistics",
  R34: "Supervisory duty to issue clear AML guidance and reporting feedback to regulated firms",
  R35: "Range of proportionate, dissuasive civil and criminal penalties for AML breaches",
  R36: "Ratification and legal implementation of international anti-crime conventions",
  R37: "Legal framework for mutual legal assistance in cross-border criminal cases",
  R38: "Legal powers to freeze and confiscate assets on behalf of foreign authorities",
  R39: "Legal framework for extraditing individuals accused of money laundering",
  R40: "Statutory powers for regulators and FIUs to exchange information with foreign peers",
};

/** Plain-English explanation of each World Bank institutional indicator by risk band. */
const GOVERNANCE_MEANING: Record<string, { lower: string; moderate: string; high: string }> = {
  "Corruption and integrity": {
    lower: "Public anti-corruption safeguards are stronger than most global peers.",
    moderate: "Public anti-corruption safeguards exist, though bribery and integrity risks still require monitoring.",
    high: "Weak control of corruption raises bribery, collusion and regulatory-capture risks.",
  },
  "Rule of law": {
    lower: "Courts, property rights and contract enforcement operate reliably.",
    moderate: "Legal institutions function reasonably well, though enforcement speed and consistency can vary.",
    high: "Weak judicial independence and unpredictable enforcement undermine legal reliability.",
  },
  "Regulatory quality": {
    lower: "Financial and business rules are clear, predictable and consistently applied.",
    moderate: "Rules and licensing oversight are workable, but can be unevenly applied in practice.",
    high: "Weak regulatory capacity leaves policy rules inconsistently enforced across sectors.",
  },
  "Government effectiveness": {
    lower: "Public agencies and civil services deliver policies reliably.",
    moderate: "Public administration functions adequately, with some institutional delivery gaps.",
    high: "Limited public-sector capacity slows oversight, licensing and enforcement execution.",
  },
  "Voice and accountability": {
    lower: "Independent media, public scrutiny and institutional accountability are well established.",
    moderate: "Some public oversight and press scrutiny exist, with moderate constraints.",
    high: "Limited public transparency and press freedom reduce external scrutiny of financial crime.",
  },
  "Political stability": {
    lower: "Low risk of political unrest, sudden policy reversal or conflict.",
    moderate: "Broadly stable politics, with occasional domestic tensions to watch.",
    high: "Elevated risk of political disruption, unrest or conflict affecting oversight.",
  },
};

function formatAssessmentMonth(ym: string | null | undefined): string | null {
  if (!ym) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/**
 * The year of the mutual evaluation behind a FATF figure, so its age is plain.
 * Technical grades can be re-rated later, and then that year is given too.
 */
export function assessedNote(iso2: string, pillar: { key: string; score: number | null }): string | null {
  if (pillar.score === null || (pillar.key !== "effectiveness" && pillar.key !== "safeguards")) return null;
  const record = getCurrentFatfAssessment(iso2);
  const year = record?.assessmentDate?.slice(0, 4);
  if (!year) return null;
  const updated = pillar.key === "safeguards" ? record?.ratingsDate?.slice(0, 4) : undefined;
  return updated && updated > year ? `assessed ${year}, updated ${updated}` : `assessed ${year}`;
}

function weightMeta(pillar: PillarEntry, sourceNote?: string | null): string {
  const pct = Math.round(pillar.appliedWeight * 100);
  const parts: string[] = [];
  if (pillar.score === null) {
    parts.push("Not weighted");
  } else if (pct > 0 && pillar.contribution !== null) {
    parts.push(`${pct}% weight · adds ${pillar.contribution.toFixed(1)} pts`);
  } else if (pct > 0) {
    parts.push(`${pct}% weight`);
  }
  if (sourceNote) parts.push(sourceNote);
  return parts.join(" · ");
}

function buildEffectivenessReason(m: HubModel, pillar: PillarEntry): PillarReason {
  const groups = indicatorsFor(m.country.iso2, "effectiveness");
  const all = groups.flatMap((g) => g.ratings);
  const record = getCurrentFatfAssessment(m.country.iso2);
  const assessedDate = formatAssessmentMonth(record?.assessmentDate);
  const sourceNote = assessedDate ? `FATF ${assessedDate}` : "FATF evaluation";

  if (pillar.score === null || all.length === 0) {
    return {
      summary: `No eligible FATF real-world effectiveness ratings are published for ${m.country.name}.`,
      meaning:
        "Missing evaluation data is never treated as low risk. The other available factors carry this weight, so firms should rely on independent checks rather than assuming strong local enforcement.",
      items: [],
      meta: weightMeta(pillar, "FATF evaluation"),
      actionLabel: "View assessment details",
    };
  }

  const low = all.filter((r) => r.rating === "Low");
  const moderate = all.filter((r) => r.rating === "Moderate");
  const strong = all.filter((r) => r.rating === "High" || r.rating === "Substantial");

  let summary: string;
  if (low.length > 0) {
    const rest = [
      moderate.length > 0 ? `Moderate on ${moderate.length}` : null,
      strong.length > 0 ? `High or Substantial on ${strong.length}` : null,
    ].filter(Boolean);
    const tail = strong.length === 0 ? " (zero High or Substantial)" : "";
    summary =
      rest.length > 0
        ? `${m.country.name} scored Low on ${low.length} of ${all.length} FATF real-world effectiveness tests and ${rest.join(", ")}${tail}.`
        : `${m.country.name} scored Low on ${low.length} of ${all.length} FATF real-world effectiveness tests${tail}.`;
  } else if (moderate.length > 0) {
    summary = `${m.country.name} scored High or Substantial on ${strong.length} of ${all.length} FATF real-world effectiveness tests and Moderate on ${moderate.length} (zero Low).`;
  } else {
    summary = `${m.country.name} scored High or Substantial across all ${all.length} FATF real-world effectiveness tests.`;
  }

  // Build plain-English "What this means" dynamically from actual scores
  const techPillar = m.publicExplanation.pillars.find((p) => p.key === "safeguards");
  const strongLawsWeakPractice =
    techPillar?.score !== null && techPillar !== undefined && techPillar.score < 3.5 && pillar.score >= 5;

  let meaning: string;
  if (pillar.score >= 7) {
    const lead = strongLawsWeakPractice
      ? `Even though written AML laws look strong (${techPillar!.score!.toFixed(1)} / 10), local enforcement and oversight are very weak in practice.`
      : `Real-world AML supervision, ownership verification and enforcement are very weak across most areas.`;
    meaning = `${lead} Firms cannot rely on local regulators or registries to catch issues and should apply independent customer, ownership and transaction checks.`;
  } else if (pillar.score >= 5) {
    const lead = strongLawsWeakPractice
      ? `Written AML laws (${techPillar!.score!.toFixed(1)} / 10) are noticeably stronger than day-to-day execution.`
      : `Real-world AML enforcement has significant gaps across several key areas.`;
    meaning = `${lead} Compliance teams should verify beneficial owners independently and strengthen ongoing monitoring for exposure tied to ${m.country.name}.`;
  } else if (pillar.score >= 3) {
    meaning = `Core AML controls work in several areas, though moderate practical gaps remain. Standard controls should be paired with targeted checks in the weaker areas below.`;
  } else {
    meaning = `Supervisors, financial intelligence units and prosecutors consistently demonstrate strong real-world AML effectiveness compared with global peers.`;
  }

  const weak: Rating[] = [...low, ...moderate];
  let items: PillarReasonItem[] = [];
  let itemsHeading: string | undefined;

  if (weak.length === 0) {
    itemsHeading = "How controls perform in practice";
    items = groups.map((g) => {
      const copy = OUTCOME_GROUP_MEANING[g.label];
      return {
        label: g.label,
        value: `${bandWord(g.risk)} · ${g.risk?.toFixed(1) ?? "N/A"}`,
        tone: ratingTone(g.risk),
        note: copy?.strong ?? g.note,
      };
    });
  } else if (weak.length <= 4) {
    itemsHeading = "Specific areas with practical gaps";
    items = weak.map((r) => {
      const exp = OUTCOME_MEANING[r.code];
      const note =
        r.rating === "Low"
          ? exp?.low ?? "Rated Low effectiveness in FATF's latest assessment."
          : exp?.moderate ?? "Rated Moderate effectiveness, with room to strengthen execution.";
      return {
        label: `${r.label} (${r.code})`,
        value: r.rating === "Low" ? "Weak" : "Mixed",
        tone: ratingTone(r.risk),
        note,
      };
    });
  } else {
    itemsHeading = "Where real-world controls fall short";
    items = [...groups]
      .sort((a, b) => (b.risk ?? -1) - (a.risk ?? -1))
      .map((g) => {
        const copy = OUTCOME_GROUP_MEANING[g.label];
        const tone = ratingTone(g.risk);
        const note =
          tone === "high"
            ? copy?.weak
            : tone === "some"
              ? copy?.mixed
              : copy?.strong;
        return {
          label: g.label,
          value: g.risk === null ? "Not rated" : `${bandWord(g.risk)} · ${g.risk.toFixed(1)}`,
          tone,
          note: note ?? g.note,
        };
      });
  }

  return {
    summary,
    meaning,
    itemsHeading,
    items,
    meta: weightMeta(pillar, sourceNote),
    actionLabel: `View all ${all.length} outcomes`,
  };
}

function buildSafeguardsReason(m: HubModel, pillar: PillarEntry): PillarReason {
  const groups = indicatorsFor(m.country.iso2, "safeguards");
  const all = groups.flatMap((g) => g.ratings);
  const rated = all.filter((r) => r.risk !== null);
  const record = getCurrentFatfAssessment(m.country.iso2);
  const ratingsDate = formatAssessmentMonth(record?.ratingsDate);
  const sourceNote = ratingsDate ? `FATF ${ratingsDate}` : "FATF R1 to R40";

  if (pillar.score === null || rated.length === 0) {
    return {
      summary: `No eligible FATF written-law compliance ratings are published for ${m.country.name}.`,
      meaning:
        "Missing legal ratings are never treated as low risk. Check local statutory obligations directly before onboarding or launching flows.",
      items: [],
      meta: weightMeta(pillar, "FATF R1 to R40"),
      actionLabel: "View assessment details",
    };
  }

  const compliant = rated.filter((r) => r.rating === "Compliant");
  const largely = rated.filter((r) => r.rating === "Largely compliant");
  const partial = rated.filter((r) => r.rating === "Partially compliant");
  const nonCompliant = rated.filter((r) => r.rating === "Not compliant");
  const passed = compliant.length + largely.length;
  const gaps = [...nonCompliant, ...partial];

  const gapSummary =
    gaps.length > 0
      ? `, with ${[
          nonCompliant.length > 0 ? `${nonCompliant.length} Non-compliant` : null,
          partial.length > 0 ? `${partial.length} Partially compliant` : null,
        ]
          .filter(Boolean)
          .join(" and ")}`
      : ", with zero Partially compliant or Non-compliant gaps";

  const summary = `Meets ${passed} of ${rated.length} FATF written-law standards (${compliant.length} Compliant, ${largely.length} Largely compliant)${gapSummary}.`;

  let meaning: string;
  if (gaps.length === 0) {
    meaning = `Written AML laws cover all rated FATF standards on paper. Always read this alongside AML/CFT effectiveness, because passing legislation alone does not guarantee active enforcement.`;
  } else if (gaps.length <= 4 && nonCompliant.length === 0) {
    meaning = `The statutory AML rulebook is broad and mostly aligned with global standards, with only ${gaps.length} targeted legal ${gaps.length === 1 ? "gap" : "gaps"} remaining below.`;
  } else if (nonCompliant.length > 0) {
    meaning = `Significant legal rules are missing or incomplete on the statute book (${nonCompliant.length} Non-compliant and ${partial.length} Partially compliant), leaving regulated firms without full local legal backing in the areas below.`;
  } else {
    meaning = `Core AML statutes exist, but ${partial.length} legal standards are only partially met, creating rulebook gaps that firms should cover with stricter internal policy.`;
  }

  const shownGaps = gaps.slice(0, 4);
  const hiddenGapCount = gaps.length - shownGaps.length;

  const items: PillarReasonItem[] = shownGaps.map((r) => {
    const topic = RECOMMENDATION_MEANING[r.code];
    const qualifier =
      r.rating === "Not compliant"
        ? "largely missing from written law."
        : "only partially covered in written law.";
    return {
      label: `${r.label} (${r.code})`,
      value: r.rating === "Not compliant" ? "Non-compliant" : "Partially compliant",
      tone: ratingTone(r.risk),
      note: topic ? `${topic}: ${qualifier}` : undefined,
    };
  });

  return {
    summary,
    meaning,
    itemsHeading: shownGaps.length > 0 ? "Specific written-law gaps" : undefined,
    items,
    extraNote:
      hiddenGapCount > 0
        ? `Plus ${hiddenGapCount} more ${hiddenGapCount === 1 ? "recommendation" : "recommendations"} rated Partially or Non-compliant.`
        : undefined,
    meta: weightMeta(pillar, sourceNote),
    actionLabel: `View all ${all.length} recommendations`,
  };
}

/** No indicators of its own: say what the figure is and where it came from. */
function buildEstimatedReason(m: HubModel, pillar: PillarEntry, key: "governance" | "stability"): PillarReason {
  const from = m.riskV3.pillars[key].estimatedFrom;
  return {
    summary: pillar.explanation,
    meaning:
      "This is an estimate, not a measurement. Check local courts, public registries and current events yourself before relying on it.",
    items: [],
    meta: weightMeta(pillar, `Estimated from ${from?.name ?? "the parent country"}`),
    actionLabel: "View how this was estimated",
  };
}

function buildGovernanceReason(m: HubModel, pillar: PillarEntry): PillarReason {
  const vintage = getGovernanceVintage(m.country.iso2);
  const indicators = indicatorsFor(m.country.iso2, "governance").sort(
    (a, b) => (b.risk ?? -1) - (a.risk ?? -1),
  );

  if (pillar.score === null || indicators.length === 0) {
    return {
      summary: `World Bank institutional indicators are not published for ${m.country.name}.`,
      meaning:
        "Missing institutional data is never treated as low risk. Review court reliability, public registries and corruption exposure independently.",
      items: [],
      meta: weightMeta(pillar, "World Bank governance"),
      actionLabel: "View indicator details",
    };
  }

  const weakest = indicators[0];
  const strongest = indicators[indicators.length - 1];
  const summary =
    weakest && strongest && weakest.label !== strongest.label
      ? `Average of ${indicators.length} World Bank institutional indicators. ${weakest.label} carries the highest risk (${weakest.risk?.toFixed(1)}/10); ${strongest.label.toLowerCase()} is strongest (${strongest.risk?.toFixed(1)}/10).`
      : `Based on World Bank institutional governance indicators (${vintage}).`;

  let meaning: string;
  if (pillar.score < 3) {
    meaning = `Courts, public agencies and anti-corruption safeguards are well established, meaning firms can generally rely on local legal processes and public records.`;
  } else if (pillar.score < 5) {
    meaning = `Public institutions function reasonably well overall compared with global peers, though moderate risk in ${weakest?.label.toLowerCase() ?? "regulatory oversight"} means firms should still verify key records independently.`;
  } else if (pillar.score < 7) {
    meaning = `Institutional weaknesses in ${weakest?.label.toLowerCase() ?? "governance"} create higher corruption, enforcement and legal-predictability risks for firms operating or transacting here.`;
  } else {
    meaning = `Severe weaknesses across public institutions, rule of law and anti-corruption controls mean official records and local enforcement offer minimal assurance.`;
  }

  return {
    summary,
    meaning,
    itemsHeading: "Institutional breakdown (highest risk first)",
    items: indicators.map((ind) => {
      const copy = GOVERNANCE_MEANING[ind.label];
      const tone = ratingTone(ind.risk);
      const note =
        tone === "high"
          ? copy?.high
          : tone === "some"
            ? copy?.moderate
            : copy?.lower;
      return {
        label: ind.label,
        value: ind.risk === null ? "Not available" : `${governanceBandWord(ind.risk)} · ${ind.risk.toFixed(1)}`,
        tone,
        note: note ?? ind.note,
      };
    }),
    meta: weightMeta(pillar, `World Bank (${vintage})`),
    actionLabel: "View indicator details",
  };
}

function buildStabilityReason(m: HubModel, pillar: PillarEntry): PillarReason {
  const vintage = getGovernanceVintage(m.country.iso2);
  const indicator = indicatorsFor(m.country.iso2, "stability")[0];

  if (pillar.score === null || !indicator) {
    return {
      summary: `World Bank political stability data is not published for ${m.country.name}.`,
      meaning:
        "Missing stability data is never treated as low risk. Check current geopolitical and domestic stability sources before relying on older assessments.",
      items: [],
      meta: weightMeta(pillar, "World Bank governance"),
      actionLabel: "View indicator details",
    };
  }

  const wbMatch = /([\d.]+)\s+out of 100/.exec(indicator.note);
  const wbScore = wbMatch ? Number(wbMatch[1]) : null;
  const bandSentence =
    pillar.score < 3
      ? "Strong political stability and very low conflict risk"
      : pillar.score < 5
        ? "Moderate political stability with manageable disruption risk"
        : pillar.score < 7
          ? "Elevated political instability or security risk"
          : "High political instability, violence or conflict risk";

  const summary =
    wbScore !== null
      ? `${bandSentence} (World Bank score ${wbScore.toFixed(1)} out of 100, where higher means more stable).`
      : `${bandSentence}, based on World Bank Political Stability and Absence of Violence (${vintage}).`;

  const effPillar = m.publicExplanation.pillars.find((p) => p.key === "effectiveness");
  let meaning: string;
  if (pillar.score < 3) {
    meaning =
      effPillar?.score !== null && effPillar !== undefined && effPillar.score >= 5
        ? `Political disruption or conflict risk is very low. Financial crime exposure in ${m.country.name} comes from AML execution gaps rather than sudden political turmoil.`
        : `Political stability is strong, making abrupt regime shifts, sanctions-triggering conflict or sudden regulatory collapse unlikely.`;
  } else if (pillar.score < 5) {
    meaning = `Broad political continuity holds, though periodic domestic tensions mean compliance teams should still monitor for abrupt policy or sanctions changes.`;
  } else if (pillar.score < 7) {
    meaning = `Elevated political or security instability can disrupt local regulators and courts, increasing the risk that older AML assessments no longer reflect conditions on the ground.`;
  } else {
    meaning = `Severe political instability or conflict sharply raises sanctions, illicit-finance and counterparty disruption risk, and weakens local supervisory capacity.`;
  }

  const tone = ratingTone(pillar.score);
  const copy = GOVERNANCE_MEANING["Political stability"];
  return {
    summary,
    meaning,
    items: [
      {
        label: "Political stability and absence of violence",
        value: `${governanceBandWord(pillar.score)} · ${pillar.score.toFixed(1)}`,
        tone,
        note:
          tone === "high"
            ? copy.high
            : tone === "some"
              ? copy.moderate
              : copy.lower,
      },
    ],
    meta: weightMeta(pillar, `World Bank (${vintage})`),
    actionLabel: "View indicator details",
  };
}

function buildIcrgReason(m: HubModel, pillar: PillarEntry): PillarReason {
  return {
    summary: `Eligible FATF mutual evaluation grades are unavailable for ${m.country.name}, so the score uses its public FATF listing status: ${m.statusHeading}.`,
    meaning: `When a country lacks eligible mutual evaluation ratings, its public FATF listing sets the AML score so high-risk jurisdictions cannot appear lower risk due to missing data.`,
    items: [
      {
        label: "Current FATF public status",
        value: m.statusHeading,
        tone: ratingTone(pillar.score),
        note: "Public FATF determinations require enhanced due diligence or countermeasures depending on list tier.",
      },
    ],
    meta: weightMeta(pillar, "FATF public list"),
    actionLabel: "View FATF status details",
  };
}

/** Build a concise, plain-English explanation for any rating bar in OverviewView. */
export function buildPillarReason(m: HubModel, pillar: PillarEntry): PillarReason {
  if ((pillar.key === "governance" || pillar.key === "stability") && m.riskV3.pillars[pillar.key].coverageStatus === "estimated") {
    return buildEstimatedReason(m, pillar, pillar.key);
  }
  if (pillar.key === "effectiveness") return buildEffectivenessReason(m, pillar);
  if (pillar.key === "safeguards") return buildSafeguardsReason(m, pillar);
  if (pillar.key === "governance") return buildGovernanceReason(m, pillar);
  if (pillar.key === "stability") return buildStabilityReason(m, pillar);
  return buildIcrgReason(m, pillar);
}
