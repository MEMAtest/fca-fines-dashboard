/** Which picture follows which section of a research paper. "" is the opening paragraphs. A test checks every heading exists. */
import type { ComponentType } from "react";
import { GUIDE_FIGURES } from "./GuideFigures.js";
import { CountryLookup, MarkSpread, OutcomeMarks, ReviewAges, TwoMaps } from "./PracticeFigures.js";
import { RULES_FIGURES } from "./RulesFigures.js";

/** Guides show each step's picture beside its text; papers show charts underneath. */
export const BESIDE = new Set(["how-to-use-regactions-country-risk"]);

export type PaperFigures = Record<string, ComponentType>;

export const PAPER_FIGURES: Record<string, PaperFigures> = {
  "global-aml-law-vs-practice-gap-2026": {
    "": TwoMaps,
    "Most countries pass on paper and struggle in practice": MarkSpread,
    "Checks by firms are the weakest point": OutcomeMarks,
    "Two scores, two different dates": ReviewAges,
    "Check a country yourself": CountryLookup,
  },
  "global-aml-thresholds-by-country-2026": RULES_FIGURES,
  "how-to-use-regactions-country-risk": GUIDE_FIGURES,
};
