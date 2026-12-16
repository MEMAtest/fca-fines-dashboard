import { aliases, UNCLASSIFIED, UNKNOWN_SECTOR } from "../../src/data/sectorGroups.js";

// SQL is generated exclusively from our checked-in vocabulary. Filter values
// are always passed separately as query parameters, never interpolated.
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const branches = Object.entries(aliases).map(([group, labels]) =>
  [...new Set([group.toLowerCase(), ...labels])].map(label =>
    "WHEN " + quote(label) + " THEN " + quote(group)
  ).join(" ")
).join(" ");
export const sectorSql = `CASE LOWER(TRIM(COALESCE(CASE WHEN regulator = 'BDI' AND firm_category = 'Credit Institution' THEN 'Unclassified' ELSE firm_category END, '')))
  WHEN '' THEN '${UNKNOWN_SECTOR}' WHEN 'n/a' THEN '${UNKNOWN_SECTOR}'
  WHEN 'sector not recorded' THEN '${UNKNOWN_SECTOR}'
  ${branches} ELSE '${UNCLASSIFIED}' END`;
