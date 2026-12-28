/** Which layout a Research article uses, and the articles written for the newer layouts. NO React imports here. */
export type ArticleTemplate = "monthly" | "yearly" | "country" | "case" | "guide" | "analysis";

/** Country risk analyses: the countries each one compares, by address. */
export const COUNTRY_STUDIES: ReadonlyArray<{ slug: string; countries: string[]; sources: Array<{ label: string; note: string; href: string }> }> = [
  { slug: "fatf-grey-list-exits-october-2026-country-risk", countries: ["CD", "CI", "BG", "MC"], sources: [
    { label: "FATF: outcomes of the October 2026 meeting", note: "Who left the grey list, and why", href: "https://www.fatf-gafi.org/en/publications/Fatfgeneral/outcomes-fatf-plenary-october-2026.html" },
    { label: "FATF: assessment ratings", note: "How each country was rated", href: "https://www.fatf-gafi.org/en/publications/Mutualevaluations/Assessment-ratings.html" },
    { label: "European Commission: high-risk third countries", note: "The EU list and how it works", href: "https://finance.ec.europa.eu/financial-crime/anti-money-laundering-and-countering-financing-terrorism-international-level_en" },
    { label: "European Commission: 7 December 2026 update", note: "The change that removes three of the four", href: "https://finance.ec.europa.eu/news/commission-updates-list-high-risk-third-countries-support-international-fight-against-financial-2026-12-07_en" },
    { label: "EU sanctions map: DR Congo", note: "The EU measures in force", href: "https://www.sanctionsmap.eu/#/main/details/11/" },
    { label: "OFAC: DR Congo sanctions", note: "The US programme", href: "https://ofac.treasury.gov/sanctions-programs-and-country-information/democratic-republic-of-the-congo-related-sanctions" },
  ] },
];

export const countryStudyFor = (slug: string) => COUNTRY_STUDIES.find((study) => study.slug === slug) ?? null;

/** Enforcement case studies. Their steps, timeline and figures are in articleProduct/caseStudies.json. */
export const CASE_STUDY_SLUGS: readonly string[] = ["monzo-fca-fine-financial-crime-controls-case-study"];

export const isCaseStudy = (slug: string) => CASE_STUDY_SLUGS.includes(slug);
