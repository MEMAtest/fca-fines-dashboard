/** Which layout a Research article uses, and the articles written for the newer layouts. NO React imports here. */
export type ArticleTemplate = "monthly" | "yearly" | "country" | "case" | "guide" | "analysis";

/** Country risk analyses: the countries each one compares, by address. */
export const COUNTRY_STUDIES: ReadonlyArray<{ slug: string; countries: string[] }> = [
  { slug: "fatf-grey-list-exits-october-2026-country-risk", countries: ["CD", "CI", "BG", "MC"] },
];

export const countryStudyFor = (slug: string) => COUNTRY_STUDIES.find((study) => study.slug === slug) ?? null;

/** Enforcement case studies. Their steps, timeline and figures are in articleProduct/caseStudies.json. */
export const CASE_STUDY_SLUGS: readonly string[] = ["monzo-fca-fine-financial-crime-controls-case-study"];

export const isCaseStudy = (slug: string) => CASE_STUDY_SLUGS.includes(slug);
