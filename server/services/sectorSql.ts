import { aliases, UNCLASSIFIED, UNKNOWN_SECTOR } from "../../src/data/sectorGroups.js";
import { UK_FIRM_SECTORS } from "../../src/data/ukFirmSectors.js";
import { READ_INDUSTRIES } from "./readIndustries.js";
import { CASE_RULES, CLEAR_NAMES, CRYPTO_BRANDS, NAME_COMES_LATER, NAME_RULES, REMITS, UNCLEAR_NAME } from "./industryRules.js";

/** The regulator's own label, the party's name, what the case says, or a regulator that covers one industry. */
export type IndustryBasis = "recorded" | "name" | "case" | "read" | "remit" | "unknown";
const UNSPECIFIED = "Financial services (unspecified)";

// SQL is generated exclusively from our checked-in vocabulary. Filter values
// are always passed separately as query parameters, never interpolated.
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
// Many large banks were recorded without a sector. A name that says it is a bank
// settles it, unless the same name says it is a broker, insurer or individual.
// Turkey's register gives everyone the same category, and writes bank as “Bankası” or at the end of a word.
// No question marks here: saved alerts replace the first one with a parameter.
const namedBank = `(COALESCE(TRIM(firm_category),'') = '' AND firm_individual ~* '\\y(bank|bancorp|banco|banque|banca|building society|ubs ag)\\y' AND firm_individual !~ '\\y[A-Z][.] BANK\\y' AND firm_individual !~* '\\y(securities|investment|investments|insurance|employee|director)\\y'
 OR regulator = 'SPK' AND firm_individual ~* '(bank|bankas[iı])\\y' AND firm_individual !~* '(menkul|portf[oö]y|sigorta|yat[iı]r[iı]m ortakl)')`;
const text = "COALESCE(breach_type,'') || ' ' || COALESCE(summary,'')";
/** The commonest labels that say nothing about the business, so the name or the regulator has to. */
const EMPTY_LABELS = ["", "n/a", "individual", "legal entity", "institution-affiliated party", "firm or individual", "unnamed party", "financial entity", "investment firm or listed issuer", "registered entity"];
const people = "('individual','unnamed party','institution-affiliated party')";

/**
 * The industry of a record, or how we know it. Both come from the same branches,
 * so the reason can never belong to a different answer.
 */
function industrySql(show: (industry: string, basis: IndustryBasis) => string): string {
  const uk = Object.entries(UK_FIRM_SECTORS).map(([group, names]) => "WHEN lower(trim(firm_individual)) IN (" + names.map(quote).join(",") + ") THEN " + show(group, "name")).join(" ");
  const labels = Object.entries(aliases).filter(([group]) => group !== UNSPECIFIED).map(([group, words]) =>
    [...new Set([group.toLowerCase(), ...words])].map((word) => "WHEN " + quote(word) + " THEN " + show(group, "recorded")).join(" ")).join(" ");
  // Labels that settle nothing come first, or every such record is compared with several hundred words.
  const empty = EMPTY_LABELS.map((word) => `WHEN ${quote(word)} THEN NULL`).join(" ");
  const vague = [UNSPECIFIED.toLowerCase(), ...aliases[UNSPECIFIED]].map(quote).join(",");
  const cases = CASE_RULES.map(([regulator, group, pattern]) => `WHEN regulator = ${quote(regulator)} AND ${text} ~* ${quote(pattern)} THEN ${show(group, "case")}`).join(" ");
  const read = Object.entries(READ_INDUSTRIES).map(([regulator, groups]) => `WHEN ${quote(regulator)} THEN CASE ${Object.entries(groups).map(([group, list]) => `WHEN lower(trim(firm_individual)) IN (${list.map(quote).join(",")}) THEN ${show(group, "read")}`).join(" ")} END`).join(" ");
  const nameRules = (counts: (group: string) => boolean) => NAME_RULES.map(([group, pieces, pattern]) => `WHEN lower(firm_individual) LIKE ANY (ARRAY[${pieces.split("|").map((piece) => quote(`%${piece}%`)).join(",")}]) AND firm_individual ~* ${quote(pattern)} THEN ${counts(group) ? show(group, "name") : "NULL"}`).join(" ");
  const names = nameRules(() => true);
  // The same order as above, so a microfinance bank is still a lender here.
  const clearNames = nameRules((group) => CLEAR_NAMES.includes(group));
  const remits = Object.entries(REMITS).map(([group, regulators]) => `WHEN regulator IN (${regulators.map(quote).join(",")}) THEN ${show(group, "remit")}`).join(" ");
  // Only where a remit or a case rule would otherwise speak first; elsewhere the name is next anyway, and patterns are slow.
  const nameFirst = [...new Set([...Object.values(REMITS).flat(), ...CASE_RULES.map(([regulator]) => regulator)])].filter((regulator) => !NAME_COMES_LATER.includes(regulator));
  // Our Italian and Dutch collectors give every party the same label, so it says nothing.
  // The first five letters rule out nearly every record; a pattern on each one doubles the time.
  const brands = `WHEN left(lower(firm_individual), 5) IN (${CRYPTO_BRANDS.map((brand) => quote(brand.slice(0, 5))).join(",")}) AND firm_individual ~* ${quote(`^(${CRYPTO_BRANDS.join("|")})\\y`)} THEN ${show("Crypto", "name")}`;
  const label = "LOWER(TRIM(COALESCE(CASE WHEN regulator = 'BDI' AND firm_category = 'Credit Institution' OR regulator = 'DNB' AND firm_category = 'Bank' THEN 'Unclassified' ELSE firm_category END, '')))";
  return `CASE WHEN regulator IN ('FCA','PRA') AND (CASE ${uk} END) IS NOT NULL THEN (CASE ${uk} END) ${brands} WHEN ${namedBank} THEN ${show("Banking", "name")} ELSE COALESCE(CASE ${label} ${empty} ${labels} END, CASE regulator ${read} END,
  CASE WHEN regulator NOT IN (${nameFirst.map(quote).join(",")}) THEN NULL WHEN ${label} NOT IN ${people} AND firm_individual !~* ${quote(UNCLEAR_NAME)} THEN CASE ${clearNames} END END, CASE ${remits} ${cases} END, CASE WHEN ${label} IN ${people} THEN NULL ELSE CASE ${names} END END,
  CASE WHEN ${label} IN (${vague}) THEN ${show(UNSPECIFIED, "recorded")} WHEN ${label} IN ('','n/a','sector not recorded') THEN ${show(UNKNOWN_SECTOR, "unknown")} ELSE ${show(UNCLASSIFIED, "unknown")} END) END`;
}

export const sectorSql = industrySql((industry) => quote(industry));
/** The industry and how it is known, as "Banking|name". */
export const industryWithBasisSql = industrySql((industry, basis) => quote(`${industry}|${basis}`));

/**
 * A quick test that every record of these industries passes, and most others fail. The full
 * rules compare each record with thousands of names and patterns, which takes ten seconds
 * across the whole record. Null when an industry is whatever the rules could not settle.
 * An industry is only "not recorded" when the regulator left its label empty.
 */
export function mayBeInSql(industries: readonly string[]): string | null {
  if (!industries.length || industries.some((group) => group !== UNKNOWN_SECTOR && !(group in aliases) || group === UNSPECIFIED)) return null;
  const wanted = (group: string) => industries.includes(group), list = (words: readonly string[]) => words.map(quote).join(",");
  const party = "lower(trim(firm_individual))";
  const labels = industries.flatMap((group) => group === UNKNOWN_SECTOR ? ["", "n/a", group.toLowerCase()] : [group.toLowerCase(), ...aliases[group]]);
  const uk = Object.entries(UK_FIRM_SECTORS).filter(([group]) => wanted(group)).flatMap(([, names]) => names);
  const regulators = [...industries.flatMap((group) => REMITS[group] ?? []), ...CASE_RULES.filter(([, group]) => wanted(group)).map(([regulator]) => regulator)];
  const read = Object.entries(READ_INDUSTRIES).flatMap(([regulator, groups]) => {
    const names = Object.entries(groups).filter(([group]) => wanted(group)).flatMap(([, found]) => found);
    return names.length ? [`regulator = ${quote(regulator)} AND ${party} IN (${list(names)})`] : [];
  });
  const pieces = [...NAME_RULES.filter(([group]) => wanted(group)).flatMap(([, words]) => words.split("|")), ...(wanted("Banking") ? ["bank", "banc", "banq", "building society", "ubs ag"] : [])];
  return "(" + [
    `lower(trim(COALESCE(firm_category,''))) IN (${list([...new Set(labels)])})`,
    ...(regulators.length ? [`regulator IN (${list([...new Set(regulators)])})`] : []),
    ...(uk.length ? [`regulator IN ('FCA','PRA') AND ${party} IN (${list(uk)})`] : []),
    ...(wanted("Crypto") ? [`left(lower(firm_individual), 5) IN (${list(CRYPTO_BRANDS.map((brand) => brand.slice(0, 5)))})`] : []),
    ...read,
    ...(pieces.length ? [`lower(firm_individual) LIKE ANY (ARRAY[${list([...new Set(pieces)].map((piece) => `%${piece}%`))}])`] : []),
  ].join(" OR ") + ")";
}

/** Keeps only records of these industries. `chosen` is the bound list of the same names. */
export function sectorIsSql(industries: readonly string[], chosen: string): string {
  const full = `${sectorSql} = ANY(${chosen}::text[])`, quick = mayBeInSql(industries);
  return quick ? `CASE WHEN ${quick} THEN ${full} ELSE false END` : full;
}
