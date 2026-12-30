import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
import { ASK_REGULATOR_CODES } from "../../src/data/askRegulators.js";
import { sectorGroup } from "../../src/data/sectorGroups.js";
import { CYBER_OPERATIONAL_RESILIENCE, CYBER_OPERATIONAL_RESILIENCE_ALIASES, resolveEnforcementConcept } from "../../src/data/enforcementConcepts.js";
import { sectorSql } from "./sectorSql.js";

export const categoryExpression = `COALESCE(CASE WHEN jsonb_typeof(breach_categories) = 'string' THEN (breach_categories #>> '{}')::jsonb ELSE breach_categories END, jsonb_build_array(COALESCE(breach_type, 'Other / not classified')))`;

/**
 * Which regulators a page counts when none is chosen. An industry covers every regulator we hold, as on the
 * industry pages that link here, so the UK's SRA, FRC, CMA and others are not missed.
 */
export const defaultRegulatorCodes = (sector?: string) => (sector?.trim() ? ASK_REGULATOR_CODES : PUBLIC_REGULATOR_CODES);

/**
 * Turns the shared page filters into SQL conditions with numbered parameters. Values are never written into the SQL.
 * `outcomePredicate` comes from outcomeCondition(), which picks the quickest way to answer it.
 */
export function buildOverviewFilter(query: Record<string, string | undefined>, outcomePredicate: string | null) {
  const { regulator, country, year, month, breachCategory, sector, q } = query;
  const conditions: string[] = [];
  const params: any[] = [];
  const add = (condition: (position: number) => string, value: unknown) => {
    params.push(value);
    conditions.push(condition(params.length));
  };

  if (regulator) {
    const regulators = regulator.split(",").map((value) => value.trim()).filter(Boolean);
    if (regulators.length > 1) add((position) => `regulator = ANY($${position})`, regulators);
    else add((position) => `regulator = $${position}`, regulators[0]);
  }
  else add((position) => `regulator = ANY($${position})`, defaultRegulatorCodes(sector));
  const countries = country?.split(",").map(c => c.trim().toUpperCase()).filter(Boolean) ?? [];
  if (countries.length > 1) add(position => `country_code = ANY($${position}::text[])`, countries);
  else if (countries.length) add(position => `country_code = $${position}`, countries[0]);
  if (year) {
    const years = year.split(",").map(Number).filter(Number.isInteger);
    if (years.length > 1) add((position) => `year_issued = ANY($${position})`, years);
    else if (years.length === 1) add((position) => `year_issued = $${position}`, years[0]);
  }
  const monthNumber = Number(month);
  if (Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12) add((position) => `month_issued = $${position}`, monthNumber);
  if (sector?.includes(",")) add(position => `${sectorSql} = ANY($${position}::text[])`, sector.split(",").map(label => sectorGroup(label)));
  else if (sector) add((position) => `${sectorSql} = $${position}`, sectorGroup(sector));
  if (q?.trim()) {
    if (resolveEnforcementConcept(q.trim()) === CYBER_OPERATIONAL_RESILIENCE) {
      const patterns = CYBER_OPERATIONAL_RESILIENCE_ALIASES.map((alias) => `%${alias}%`);
      add((position) => `(summary ILIKE ANY($${position}::text[]) OR breach_type ILIKE ANY($${position}::text[]) OR breach_categories::text ILIKE ANY($${position}::text[]))`, patterns);
    } else {
      add((position) => `(firm_individual ILIKE $${position} OR summary ILIKE $${position} OR breach_type ILIKE $${position} OR regulator ILIKE $${position})`, `%${q.trim()}%`);
    }
  }
  if (breachCategory) {
    const categories = breachCategory.split(",").map((value) => value.trim()).filter(Boolean);
    add(
      (position) => `EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(${categoryExpression}) AS selected_theme(value)
        WHERE selected_theme.value = ANY($${position}::text[])
      )`,
      categories,
    );
  }
  if (outcomePredicate) conditions.push(outcomePredicate);

  return { conditions, params, countries };
}
