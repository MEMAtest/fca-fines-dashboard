// Eurostat permits commercial re-use with attribution only for certain
// territories. EU, EFTA and five confirmed EU candidates with national data,
// 27 Dec 2026. See https://ec.europa.eu/eurostat/help/copyright-notice .
// Do not infer eligibility from a row's presence (e.g. Kosovo or UK regions).
const allowed = new Set("BE BG CZ DK DE EE IE EL ES FR HR IT CY LV LT LU HU MT NL AT PL PT RO SI SK FI SE IS LI NO CH AL BA ME MK RS".split(" "));
const categories = {
  fraud: ["ICCS0701", "Fraud"],
  laundering: ["ICCS07041", "Money laundering"],
  cyber: ["ICCS0903", "Acts against computer systems"],
  group: ["ICCS09051", "Participation in an organized criminal group"],
} as const;
type Category = keyof typeof categories;
type Counts = Partial<Record<Category, { current: number; previous: number | null }>>;
type Axis = { category: { index: Record<string, number>; label: Record<string, string> } };
type Table = {
  id: string[]; size: number[]; dimension: Record<string, Axis>;
  value: Record<string, number>; status?: Record<string, string>;
  extension: { id: string; annotation: { type: string; text?: string }[] };
};
export function recordedCrime(raw: string) {
  const j: Table = JSON.parse(raw);
  const { freq, iccs, unit, geo, time } = j.dimension;
  if (j.extension.id !== "CRIM_OFF_CAT" ||
      !j.extension.annotation.some(a => a.type === "SOURCE_INSTITUTIONS" && a.text === "Eurostat") ||
      j.id.join() !== "freq,iccs,unit,geo,time" || j.size.join() !== "1,25,1,41,3" ||
      freq.category.index.A !== 0 || unit.category.index.NR !== 0 ||
      time.category.index["2023"] !== 1 || time.category.index["2024"] !== 2)
    throw Error("Review Eurostat source, dimensions, rights and reporting years");
  for (const [i, name] of j.id.entries()) {
    const ids = Object.values(j.dimension[name].category.index);
    if (new Set(ids).size !== j.size[i] || ids.length !== j.size[i] ||
        ids.some(n => !Number.isInteger(n) || n < 0 || n >= j.size[i]))
      throw Error("Invalid Eurostat index: " + name);
  }
  function count(index: number) {
    const n = j.value[index];
    if (n == null) return null;
    if (j.status?.[index] || !Number.isSafeInteger(n) || n < 0)
      throw Error("Review Eurostat flags or value at " + index);
    return n;
  }
  const output: Record<string, Counts> = {};
  for (const country of allowed) {
    const pos = geo.category.index[country];
    if (pos == null) throw Error("Missing Eurostat country " + country);
    const observations: Counts = {};
    for (const key of Object.keys(categories) as Category[]) {
      const [code, label] = categories[key];
      if (iccs.category.label[code] !== label || iccs.category.index[code] == null)
        throw Error("Review offence definition " + code);
      const offset = (iccs.category.index[code] * j.size[3] + pos) * j.size[4];
      const current = count(offset + 2);
      if (current !== null) observations[key] = { current, previous: count(offset + 1) };
    }
    if (Object.keys(observations).length) output[country === "EL" ? "GR" : country] = observations;
  }
  if (!Object.keys(output).length) throw Error("Empty Eurostat extract");
  return output;
}
