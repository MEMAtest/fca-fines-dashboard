/**
 * The penalty an ADGM FSRA notice actually imposes. FSRA notices also quote client money, licence
 * limits, starting figures and the pre-discount sum, so the largest figure in the text is wrong.
 */
const OPERATIVE = /(?<!would have )\bimpos(?:e|es|ed)\b[\s\S]{0,220}?\ba(?:n)?\s+(?:amended\s+|total\s+)?(?:financial\s+)?penalty\s+of\s+(USD|US\$|AED)\s*([\d,]+(?:\.\d+)?)(\s+million)?/i;

export function parseFsraPenalty(text: string): { amount: number; currency: "USD" | "AED" } | null {
  const match = text.replace(/\s+/g, " ").match(OPERATIVE);
  if (!match) return null;
  const amount = Number(match[2]!.replace(/,/g, "")) * (match[3] ? 1_000_000 : 1);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency: match[1]!.toUpperCase() === "AED" ? "AED" : "USD" };
}
