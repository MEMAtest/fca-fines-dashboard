import { aliases, UNCLASSIFIED, UNKNOWN_SECTOR } from "../../src/data/sectorGroups.js";
import { UK_FIRM_SECTORS } from "../../src/data/ukFirmSectors.js";

// SQL is generated exclusively from our checked-in vocabulary. Filter values
// are always passed separately as query parameters, never interpolated.
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const branches = Object.entries(aliases).map(([group, labels]) =>
  [...new Set([group.toLowerCase(), ...labels])].map(label =>
    "WHEN " + quote(label) + " THEN " + quote(group)
  ).join(" ")
).join(" ");
// Many large banks were recorded without a sector. A name that says it is a bank
// settles it, unless the same name says it is a broker, insurer or individual.
// Turkey's register gives everyone the same category, and writes bank as “Bankası” or at the end of a word.
// No question marks here: saved alerts replace the first one with a parameter.
const namedBank = `(COALESCE(TRIM(firm_category),'') = '' AND firm_individual ~* '\\y(bank|bancorp|banco|banque|banca|building society|ubs ag)\\y' AND firm_individual !~* '\\y(securities|investment|investments|insurance|employee|director)\\y'
 OR regulator = 'SPK' AND firm_individual ~* '(bank|bankas[iı])\\y' AND firm_individual !~* '(menkul|portf[oö]y|sigorta|yat[iı]r[iı]m ortakl)')`;
const ukFirm = Object.entries(UK_FIRM_SECTORS).map(([group, names]) => "WHEN lower(trim(firm_individual)) IN (" + names.map(quote).join(",") + ") THEN " + quote(group)).join(" ");
export const sectorSql = `CASE WHEN regulator IN ('FCA','PRA') AND (CASE ${ukFirm} END) IS NOT NULL THEN (CASE ${ukFirm} END) WHEN ${namedBank} THEN 'Banking' ELSE CASE LOWER(TRIM(COALESCE(CASE WHEN regulator = 'BDI' AND firm_category = 'Credit Institution' THEN 'Unclassified' ELSE firm_category END, '')))
  WHEN '' THEN '${UNKNOWN_SECTOR}' WHEN 'n/a' THEN '${UNKNOWN_SECTOR}'
  WHEN 'sector not recorded' THEN '${UNKNOWN_SECTOR}'
  ${branches} ELSE '${UNCLASSIFIED}' END END`;
