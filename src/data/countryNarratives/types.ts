export interface CountryNarrative {
  /** One-line summary for the report hero. */
  summary: string;
  /** 3-4 bullets: why this country matters for financial-crime risk. */
  whyItMatters: string[];
  /** A grounded analysis paragraph. */
  analysis: string;
  /** A forward-looking outlook paragraph. */
  outlook: string;
  /** 3-4 key watchpoints for firms. */
  keyWatchpoints: string[];
}

