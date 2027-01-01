/**
 * Financial-crime cases whose one-line summary in the fines table never says so. Monzo's reads "breaches of
 * PRIN 3 and s.55L ... related to conduct"; the notice itself is about its financial crime controls.
 */
const NOTICE_EXTRA_CATEGORIES: Record<string, string[]> = {
  'https://www.fca.org.uk/publication/final-notices/monzo-bank-limited.pdf': ['AML'],
};

const BREACH_KEYWORDS: { pattern: RegExp; label: string }[] = [
  // Financial Crime & AML
  // SYSC 6.3 is the FCA's financial-crime systems chapter, so a notice that cites it by number is an AML case.
  { pattern: /money laundering|\baml|anti-money|financial crime|proceeds of crime|sanctions?|terrorist financ|\bSYSC\b[^;]{0,40}\b6\.3\.\d/i, label: 'AML' },
  // "Misleading" alone is not fraud: an advert that was not "clear, fair and not misleading", or results published
  // carelessly, carried this label until January 2027. It now needs a word that says somebody meant it.
  { pattern: /fraud|dishonest|decepti|forgery|deliberately [^.]{0,30}(mislead|false)|altering [^.]{0,60}mislead/i, label: 'FRAUD' },

  // Systems & Controls
  { pattern: /systems? and controls?|SYSC|control (framework|failure|weakness)|inadequate controls?|risk management|operational risk/i, label: 'SYSTEMS_CONTROLS' },
  { pattern: /governance|oversight|board|senior management|SM&CR|SMCR|approved person|CF\d|controlled function/i, label: 'GOVERNANCE' },

  // Client Protection
  { pattern: /client money|client assets?|cass|CASS|segregat|safeguard/i, label: 'CLIENT_MONEY' },
  { pattern: /consumer duty|mislead(ing)? (consumer|customer)s?|treating customers fairly|tcf|customer(s)?( )?('s)? (best )?interest|fair treatment|vulnerable customer/i, label: 'CONDUCT' },
  { pattern: /mis-?sell|unsuitable|suitability|advice|recommend|inappropriate/i, label: 'MIS_SELLING' },
  { pattern: /best execution|execution quality|order handling|fair dealing/i, label: 'BEST_EXECUTION' },

  // Market Integrity
  // "Market conduct" and "market protection" are the FCA's own headings for it, and its LIBOR and gold-fix cases belong here.
  { pattern: /market (abuse|manipulation|misconduct|conduct|protection)|insider (dealing|trading|information)|inside information|manipulat|front.?running|layering|spoofing|\bbenchmarks?\b|\bLIBOR\b/i, label: 'MARKET_ABUSE' },
  // Capitals only: /MAR/i found "market", "margin" and "March".
  { pattern: /\bMAR\b/, label: 'MARKET_ABUSE' },
  { pattern: /listing (rules?|principles?)|(publication|publishing) of misleading|misleading information not to be published/i, label: 'DISCLOSURE' },
  { pattern: /conflict(s)? of interest|chinese wall|information barrier/i, label: 'CONFLICTS' },

  // Communications & Disclosure
  { pattern: /financial promotion|marketing|advert|promot|communicat(?!ions by auditors)|disclosure/i, label: 'FINANCIAL_PROMOTIONS' },
  { pattern: /report(ing)?|regulatory report|transaction report|SUP|supervision|filing|submit/i, label: 'REPORTING' },
  { pattern: /record.?keep|documentation|audit trail|data|retention/i, label: 'RECORD_KEEPING' },

  // Specific Products
  { pattern: /pension|annuit|retirement|SIPP|drawdown/i, label: 'PENSIONS' },
  { pattern: /mortgage|lending|loan|credit|borrower/i, label: 'LENDING' },
  { pattern: /insurance|insurer|underwriting|claims?( )?handling|policy/i, label: 'INSURANCE' },
  { pattern: /investment|portfolio|fund|asset management|wealth management/i, label: 'INVESTMENT' },
  { pattern: /payment|PSD|e-?money|remittance|transfer/i, label: 'PAYMENTS' },

  // Regulatory Breaches
  { pattern: /principle(s)?( \d+)?|PRIN|threshold condition|authoris(ation|ed)|permission|regulated activit/i, label: 'PRINCIPLES' },
  { pattern: /complaint(s)?( )?handling|redress|compensation|refund/i, label: 'COMPLAINTS' },
  { pattern: /capital|liquidity|prudential|solvency|financial resource/i, label: 'PRUDENTIAL' },
];

export function detectPrimaryBreach(text: string): string | null {
  const entry = BREACH_KEYWORDS.find((item) => item.pattern.test(text));
  return entry ? entry.label : null;
}

export function breachCategoriesFor(summary: string, noticeUrl: string | null): string[] {
  const found = BREACH_KEYWORDS.filter((item) => item.pattern.test(summary)).map((item) => item.label);
  return [...new Set([...(NOTICE_EXTRA_CATEGORIES[noticeUrl ?? ''] ?? []), ...found])];
}
