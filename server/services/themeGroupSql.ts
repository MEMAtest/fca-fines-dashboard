import { THEME_GROUPS } from "../../src/data/themeGroups.js";
import { categoryExpression } from "./overviewFilter.js";

// Built only from our own checked-in list, so it is safe to write into the SQL.
const code = `trim(both '_' from regexp_replace(upper(trim(category.value)), '[^A-Z0-9]+', '_', 'g'))`;

/** The one subject group each case counts towards. Same order as themeGroupOf. */
export const themeGroupSql = `COALESCE((
  SELECT CASE MIN(CASE ${THEME_GROUPS.slice(0, -1).map((group, index) => `WHEN ${code} IN (${group.categories.map((value) => `'${value}'`).join(",")}) THEN ${index}`).join(" ")} END)
    ${THEME_GROUPS.slice(0, -1).map((group, index) => `WHEN ${index} THEN '${group.key}'`).join(" ")} END
  FROM jsonb_array_elements_text(${categoryExpression}) category(value)), 'other')`;
