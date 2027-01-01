/** Articles picked by hand to follow each one. Everything else falls back to the nearest in subject. */
const FCA_BASICS = ["20-biggest-fca-fines-of-all-time", "fca-enforcement-trends-2013-2025", "fca-aml-fines-anti-money-laundering"];

export const RELATED_ARTICLES: Record<string, string[]> = {
  "global-aml-law-vs-practice-gap-2026": ["global-aml-thresholds-by-country-2026", "how-to-use-regactions-country-risk", "state-of-global-aml-enforcement-h1-2026"],
  "global-aml-thresholds-by-country-2026": ["global-aml-law-vs-practice-gap-2026", "how-to-use-regactions-country-risk", "global-aml-enforcement-comparison-2026"],
  "how-to-use-regactions-country-risk": ["global-aml-law-vs-practice-gap-2026", "global-aml-thresholds-by-country-2026", "fca-fines-database-how-to-search"],
  "20-biggest-fca-fines-of-all-time": ["fca-fines-banks-complete-list", "fca-enforcement-trends-2013-2025", "fca-aml-fines-anti-money-laundering"],
  "fca-fines-2025-complete-list": ["fca-enforcement-trends-2013-2025", "20-biggest-fca-fines-of-all-time", "fca-aml-fines-anti-money-laundering"],
  "fca-fines-database-how-to-search": ["fca-fines-enforcement-guide", "fca-final-notices-explained", "20-biggest-fca-fines-of-all-time"],
  "fca-aml-fines-anti-money-laundering": ["monzo-fca-fine-financial-crime-controls-case-study", "fca-fines-banks-complete-list", "20-biggest-fca-fines-of-all-time"],
  "fca-fines-banks-complete-list": ["monzo-fca-fine-financial-crime-controls-case-study", "20-biggest-fca-fines-of-all-time", "fca-aml-fines-anti-money-laundering"],
  "fca-enforcement-trends-2013-2025": FCA_BASICS,
  "fca-final-notices-explained": ["monzo-fca-fine-financial-crime-controls-case-study", "fca-fines-database-how-to-search", "senior-managers-regime-fca-fines"],
  "senior-managers-regime-fca-fines": ["fca-fines-individuals-personal-accountability", "fca-final-notices-explained", "20-biggest-fca-fines-of-all-time"],
  "regulatory-roundup-december-2026": ["fca-fines-december-2026", "fca-fines-2026-annual-review", "regulatory-roundup-october-2026"],
  "fca-enforcement-outlook-february-2026": ["fca-fines-february-2026", "fca-fines-january-2026", "fca-enforcement-trends-2013-2025"],
  "fca-fines-individuals-personal-accountability": ["senior-managers-regime-fca-fines", "fca-final-notices-explained", "20-biggest-fca-fines-of-all-time"],
  "fca-fines-insurance-sector": ["fca-fines-banks-complete-list", "fca-aml-fines-anti-money-laundering", "20-biggest-fca-fines-of-all-time"],
  "global-aml-enforcement-comparison-2026": ["fca-aml-fines-anti-money-laundering", "payments-firms-fca-aml-enforcement", "fincen-fines-enforcement-guide"],
  "payments-firms-fca-aml-enforcement": ["global-aml-enforcement-comparison-2026", "fca-aml-fines-anti-money-laundering", "fca-fines-database-how-to-search"],
  "payment-firm-fines": ["monzo-fca-fine-financial-crime-controls-case-study", "board-guide-aml-controls", "fincen-fines-enforcement-guide"],
  "fca-fines-enforcement-guide": ["fca-fines-database-how-to-search", "fca-fines-2025-complete-list", "fca-aml-fines-anti-money-laundering"],
  "monzo-fca-fine-financial-crime-controls-case-study": ["fca-aml-fines-anti-money-laundering", "board-guide-aml-controls", "fca-fines-july-2025"],
  "fatf-grey-list-exits-october-2026-country-risk": ["state-of-global-aml-enforcement-h1-2026", "aml-kyc-enforcement-trends", "sanctions-compliance-enforcement"],
};
