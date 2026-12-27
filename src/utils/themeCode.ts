/** "Market abuse" and "MARKET_ABUSE" are the same category. */
export function normaliseThemeCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
}
