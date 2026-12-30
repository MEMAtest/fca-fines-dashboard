/**
 * Which part of the score moved. Worked out by comparing the parts themselves,
 * so a reason is a fact about the calculation and never a guess from the news.
 */
import type { CountryRiskV3Result } from "./countryRiskV3.js";

export type ScorePart = "effectiveness" | "safeguards" | "fatf-status" | "governance" | "minimum" | "stability";

/** One value per part, in SCORE_PARTS order. Null means the part does not apply to the country. */
export type ScoreParts = Array<number | null>;

export const SCORE_PARTS: readonly ScorePart[] = ["effectiveness", "safeguards", "fatf-status", "governance", "minimum", "stability"];

const PART_REASONS: Record<ScorePart, string> = {
  effectiveness: "new FATF ratings of how well its controls work",
  safeguards: "new FATF ratings of its laws and rules",
  "fatf-status": "a change in its FATF list status",
  stability: "new World Bank political stability figures",
  governance: "new World Bank governance figures",
  minimum: "a change in the minimum score that applies to it",
};

export function scoreParts(result: CountryRiskV3Result): ScoreParts {
  const { effectiveness, safeguards, icrg, governance } = result.pillars;
  return [
    effectiveness.score, safeguards.score, icrg?.score ?? null, governance.score,
    result.minimumScore?.applied ? result.minimumScore.value : null, result.pillars.stability?.score ?? null,
  ];
}

export function movedParts(before: ScoreParts | undefined, after: ScoreParts | undefined): ScorePart[] {
  if (!before || !after) return [];
  return SCORE_PARTS.filter((_, index) => (before[index] ?? null) !== (after[index] ?? null));
}

/** "New FATF ratings of its laws and rules, and new World Bank governance figures." Empty when nothing is known. */
export function movedPartsSentence(parts: readonly ScorePart[]): string {
  const unique = SCORE_PARTS.filter((part) => parts.includes(part));
  const reasons = unique.includes("effectiveness") && unique.includes("safeguards")
    ? ["new FATF ratings of its laws and of how well its controls work", ...unique.filter((part) => part !== "effectiveness" && part !== "safeguards").map((part) => PART_REASONS[part])]
    : unique.map((part) => PART_REASONS[part]);
  if (!reasons.length) return "";
  const text = reasons.length === 1 ? reasons[0] : `${reasons.slice(0, -1).join(", ")}, and ${reasons[reasons.length - 1]}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}
