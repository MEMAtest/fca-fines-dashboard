/** Korean sums as printed: "1억6,400만원", "387억 45백만원", "4천 2백만원", "19.2백만원", "23,000,000원". */
const NUMBER = "\\d[\\d,]*(?:\\.\\d+)?";
const SUM = new RegExp(
  `(?:(${NUMBER})\\s*억\\s*(?:원|(?=\\s*\\d)))?\\s*`
  + `(?:(${NUMBER})\\s*천\\s*(${NUMBER})\\s*백\\s*만\\s*원|(${NUMBER})\\s*(천만|백만|만|천|백)?\\s*원)?`, "g");
const UNIT: Record<string, number> = { 천만: 10_000_000, 백만: 1_000_000, 만: 10_000, 천: 1_000, 백: 100 };
const value = (text: string) => Number(text.replace(/,/g, ""));

/** Every sum in the text, in won. */
export function koreanWonSums(text: string): number[] {
  const sums: number[] = [];
  for (const [whole, eok, thousands, hundreds, plain, unit] of text.matchAll(SUM)) {
    if (!whole.trim()) continue;
    let sum = eok ? value(eok) * 100_000_000 : 0;
    if (thousands && hundreds) sum += value(thousands) * 10_000_000 + value(hundreds) * 1_000_000;
    else if (plain) sum += value(plain) * (unit ? UNIT[unit]! : 1);
    if (sum > 0) sums.push(Math.round(sum));
  }
  return sums;
}
