/**
 * Words that earn a case a serious label: market abuse or money laundering.
 *
 * Until January 2027 the scrapers looked for loose letters. "Trading" marked every FINRA firm with Trading in its
 * name, "market" marked nearly every Malaysian case because the law is the Capital Markets and Services Act, and "aml"
 * was found inside the Danish "samlet" and "aklama" inside the Turkish for custody, "saklama".
 */
export const MARKET_ABUSE_WORDS =
  /market (?:manipulation|abuse|misconduct|rigging)|manipulat|insider|inside information|false trading|front[- ]?running|spoofing|layering|wash (?:trad|sale)|marking the close/i;

/** Starts a word, so AMLA and AMLO count and "samlet" does not. */
export const AML_WORDS = /\baml|money[- ]laundering|terroris[mt] financing|financing of terrorism|\bcft\b|\bctf\b/i;

/** Turkish: "aklama" is laundering, "saklama" is custody. */
export const TURKISH_LAUNDERING = /(?<![\p{L}])aklama/u;
