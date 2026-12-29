/**
 * The penalty Finanstilsynet imposed, from the text of its decision, in Norwegian or English:
 * "impose a violation penalty of NOK 1 500 000 on ...", "ilegger ... et overtredelsesgebyr på NOK 50 millioner".
 * Other sums in a decision (share values, earlier warnings, maximum penalties) are passed over.
 */
const PENALTY = "(?:overtredelsesgebyret|overtredelsesgebyr|(?:violation|administrative) (?:penalty|fine)|administrative pecuniary sanction)";
const SUM = "(?:(?:NOK|kroner|kr)\\.?\\s*(\\d{1,3}(?:[ .,]\\d{3})+|\\d+(?:,\\d)?)(\\s*millio(?:ner|n))?|(\\d{1,3}(?:[ .,]\\d{3})+|\\d+(?:,\\d)?)(\\s*millio(?:ner|n))?(?:\\s*[–-][^–-]{3,30}[–-])?\\s*(?:kroner|NOK)\\b)";
const GAP = "(?:(?!\\b(?:maximum|maksim\\w*|opptil|up to|inntil|øvre)\\b)[^.;]|\\.(?!\\s+[A-ZÆØÅ])){0,160}?";

export function ftnoPenalty(text: string): number | null {
  const plain = text.replace(/[\s\u00a0\u202f]+/g, " ");
  const counts = new Map<number, number>();
  for (const pattern of [
    new RegExp(`\\b(?:ilegge\\w*|impos\\w+|plikter|set|re-issue)\\b${GAP}${PENALTY}${GAP}${SUM}`, "gi"),
    new RegExp(`\\b${PENALTY}${GAP}${SUM}`, "gi"),
  ]) {
    for (const match of plain.matchAll(pattern)) {
      const digits = (match[1] ?? match[3]).replace(/[.,\s]+$/, "");
      const million = Boolean(match[2] ?? match[4]);
      const value = million ? Number(digits.replace(/\s/g, "").replace(",", ".")) * 1_000_000 : Number(digits.replace(/[\s.,]/g, ""));
      if (Number.isFinite(value) && value >= 10_000) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    // The operative sentence settles it; the looser pattern is only for a decision without one.
    if (counts.size) break;
  }
  const [best, next] = [...counts].sort((a, b) => b[1] - a[1]);
  return !best || (next && next[1] === best[1]) ? null : best[0];
}
