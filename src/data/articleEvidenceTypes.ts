/** Shapes in articleEvidence.ts, which scripts/generate-article-evidence.ts writes. */

/** Who, which regulator, when, the penalty in its own currency, our page and the official one. */
export interface ArticleCase {
  name: string;
  regulator: string;
  date: string;
  gbp: number;
  /** Empty when no amount is confirmed. */
  penalty: string;
  href: string;
  /** Empty when we hold no link worth opening. */
  notice: string;
  /** The link is the regulator's register, not a page about this case. */
  register?: boolean;
}

export interface ArticleMonth {
  actions: number;
  priced: number;
  bands: number[];
  regulators: Array<[string, number]>;
  themes: Array<[string, number]>;
  noTheme: number;
  cases: ArticleCase[];
  fca: ArticleCase[];
}

export interface ArticleCountry {
  name: string;
  slug: string;
  score: number;
  band: string;
  drivers: Array<{ label: string; score: number; weight: number; points: number }>;
  fatf: string | null;
  minimum: string | null;
}

export interface ArticleEvidence {
  updated: string;
  /** Actions on our record for each regulator with a guide: how many, first year, latest year. */
  counts: Record<string, [number, number, number]>;
  regulators: Record<string, ArticleCase[]>;
  themes: Record<"AML" | "MARKET_ABUSE" | "SANCTIONS" | "CUSTOMERS" | "CYBER", ArticleCase[]>;
  fca: Record<"largest" | "aml" | "banks" | "people" | "insurance" | "conduct", ArticleCase[]> & { years: Record<string, ArticleCase[]> };
  months: Record<string, ArticleMonth>;
  countries: Record<string, ArticleCountry>;
  countryAverage: number;
}
