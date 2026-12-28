import { FileText, Layers, LineChart, ShieldAlert, Users, type LucideIcon } from "lucide-react";
import { CONTROL_DEFINITIONS, matchControlEvidence } from "../../data/controlTaxonomy.js";
import { themeGroupOf, type ThemeGroupKey } from "../../data/themeGroups.js";
import type { FineRecord } from "../../types.js";
import { describeFineAmount } from "../../utils/fineAmountLabel.js";
import { formatBreachCategory, isActionTypeCategory, isThemeCategory } from "../../utils/labelConversion.js";

const GROUP_ICONS: Record<ThemeGroupKey, LucideIcon> = {
  financial_crime: ShieldAlert,
  customers: Users,
  markets: LineChart,
  controls: Layers,
  other: FileText,
};

const categoriesOf = (record: FineRecord) =>
  record.breach_categories?.length ? record.breach_categories : record.breach_type ? [record.breach_type] : [];

export const groupOf = (record: FineRecord) => themeGroupOf(categoriesOf(record));
export const iconOf = (record: FineRecord) => GROUP_ICONS[groupOf(record)];

const NOT_A_SUBJECT = /^(serious|very[ _]serious|other.*|not classified)$/i;
/** Long values are whole headlines copied into the field, not a subject. */
const isShort = (value: string) => value.length <= 48 && value.split(/\s+/).length <= 6;

/** What the case was about, in words, with each label once. */
export function subjectTags(record: FineRecord): Array<{ code: string; label: string }> {
  const seen = new Set<string>();
  return categoriesOf(record)
    .filter((code) => isShort(code) && isThemeCategory(code) && !NOT_A_SUBJECT.test(code.trim()))
    .map((code) => ({ code, label: formatBreachCategory(code.trim()) }))
    .filter(({ label }) => !seen.has(label.toLowerCase()) && Boolean(seen.add(label.toLowerCase())));
}

/** What the regulator did, such as "Prohibition". */
export function actionTags(record: FineRecord): string[] {
  return [...new Set(categoriesOf(record).filter((code) => isActionTypeCategory(code)).map((code) => formatBreachCategory(code)))];
}

/** A card shows up to three words about a case: its subjects first, then what the regulator did. */
export function cardTags(record: FineRecord): string[] {
  return [...subjectTags(record).map((tag) => tag.label), ...actionTags(record)].slice(0, 3);
}

const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|Ltd|Inc|Co|Corp|No|St|v|vs|art|Art|para|approx|Sr|Jr|S\.p\.A|S\.A)|\b[A-Z])\.$/;

/** Drops page furniture that some regulator sites put before the first real sentence. The wording itself is untouched. */
export function tidySummary(summary: string | null | undefined): string {
  return (summary ?? "").replace(/\s+/g, " ").trim()
    .replace(/^Japanese version\s*(?:\([^)]*\)\s*)?(?:[A-Z][a-z]+ \d{1,2}, \d{4}\s*)?(?:Securities and Exchange Surveillance Commission\s+)?/, "")
    .replace(/^<\s*Summary\s*>\s*/i, "");
}

/** The first sentence, when it is a sensible length to headline the case, and what follows it. */
export function splitSummary(summary: string): { headline: string | null; rest: string } {
  const text = tidySummary(summary);
  const parts = text.split(/(?<=[.!?])\s+(?=["“]?[A-Z0-9])/);
  let headline = "";
  let used = 0;
  while (used < parts.length) {
    headline = headline ? `${headline} ${parts[used]}` : parts[used];
    used += 1;
    if (!ABBREVIATION.test(headline)) break;
  }
  if (headline.length < 40 || headline.length > 220 || !/[.!?]$/.test(headline)) return { headline: null, rest: text };
  const rest = parts.slice(used).join(" ");
  // A stray closing line reads badly on its own, so keep the whole summary together.
  if (rest && rest.length < 60) return { headline: null, rest: text };
  return { headline, rest };
}

/** A label inside a sentence: small letters, but AML stays AML. */
export const inSentence = (label: string) =>
  label.split(" ").map((word) => (/^[^a-z]{2,}$/.test(word) ? word : word.toLowerCase())).join(" ");

export function fallbackHeadline(record: FineRecord): string {
  const subjects = subjectTags(record).slice(0, 2).map((tag) => inSentence(tag.label));
  const who = record.regulator_full_name || record.regulator;
  return subjects.length ? `A case about ${subjects.join(" and ")}, published by ${who}.` : `A case published by ${who}.`;
}

export interface ControlCheck { code: string; label: string; description: string }

/** Controls the case text names, with our plain description of each. Nothing is guessed from the subject alone. */
export function controlChecks(record: FineRecord): ControlCheck[] {
  const matches = record.control_matches?.length
    ? record.control_matches
    : matchControlEvidence({
      firmIndividual: record.firm_individual,
      summary: record.summary,
      breachType: record.breach_type,
      breachCategories: record.breach_categories,
    });
  const codes = [...new Set(matches.map((match) => match.code))].slice(0, 3);
  return codes.flatMap((code) => {
    const definition = CONTROL_DEFINITIONS.find((item) => item.code === code);
    return definition ? [{ code, label: definition.label, description: definition.description }] : [];
  });
}

/** The money, and how far it can be relied on. */
export function amountConfidence(record: FineRecord): { value: string; note: string; disclosed: boolean } {
  const { state, value } = describeFineAmount(record);
  if (record.requires_amount_review) {
    return { value, disclosed: false, note: "We are still checking this figure, so we leave it out of totals." };
  }
  if (state === "disclosed") {
    const how = record.amount_quality === "verified_override"
      ? "We checked this figure by hand against the official source."
      : record.amount_quality === "derived_explicit"
        ? "Taken from an amount stated in the regulator’s wording."
        : "Recorded from the regulator’s publication. Check the notice before you quote it.";
    return { value, disclosed: true, note: `${how} Shown in pounds; other currencies are converted.` };
  }
  const note = state === "undisclosed"
    ? "The regulator did not publish a figure we can record. This is not the same as no penalty."
    : /^Fine (?:partly )?suspended$/.test(value)
      ? "The regulator set a fine but put all or part of it on hold, so it may never be paid in full. We describe it and leave it out of totals."
    : value === "Shared amount, counted once"
      ? "Several parties share this amount, so we count it on one record only."
    : state === "non-monetary"
      ? "This action did not carry a money penalty."
      : state === "pending"
        ? "The case had not reached an outcome when it was recorded."
        : state === "alert"
          ? "This is a public warning, not a penalty."
          : "We do not hold penalty details for this record.";
  return { value, disclosed: false, note };
}
