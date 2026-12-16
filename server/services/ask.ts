import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
import { relationship } from "../../src/data/askRelationships.js";
import { parseAsk } from "../../src/data/ask.js";
import { buildControlCandidateCaseSourceSql } from "./controlDiscoverySql.js";
import { CONTROL_TAXONOMY_VERSION } from "../../src/data/controlTaxonomy.js";
import { sectorSql } from "./sectorSql.js";
import { enforcementFinesOnlyPredicate } from "./enforcementOutcomeSql.js";

// Read-only, bounded answers. Never count a mention of the company in a summary.
// Use the same public IDs for every breakdown and every evidence page.
export function askQuery(query: Record<string, string>) {
  const p = parseAsk(query.ask);
  if (p.error) return null;
  const params: (string | string[] | number | number[])[] = [];
  const bind = (value: (typeof params)[number]) => {
    params.push(value);
    return "$" + params.length;
  };
  const rules = [
    "regulator = ANY(" +
      bind(p.codes.length ? p.codes : [...PUBLIC_REGULATOR_CODES]) +
      "::text[])",
  ];
  if (p.countries.length)
    rules.push("country_code = ANY(" + bind(p.countries) + "::text[])");
  const year = Number(query.askYear);
  if (
    year &&
    (!Number.isInteger(year) ||
      year < 1900 ||
      year > new Date().getUTCFullYear())
  )
    return null;
  if (year || p.years.length)
    rules.push(
      "year_issued = ANY(" + bind(year ? [year] : p.years) + "::int[])",
    );
  if (p.industries.length)
    rules.push(sectorSql + " = ANY(" + bind(p.industries) + "::text[])");
  if (p.topics.length)
    rules.push("breach_categories ?| " + bind(p.topics) + "::text[]");
  const profile = relationship(p.firm);
  const scope = query.askScope || (p.group ? "verified" : "company");
  if (scope === "verified" && !profile) return null;
  const group = scope === "group";
  if (p.firm) {
    if (group) {
      const name = bind((profile?.family.brand ?? p.firm).toLowerCase());
      rules.push(
        `starts_with(lower(trim(firm_individual)),${name}) AND substring(lower(trim(firm_individual)) from length(${name})+1 for 1) IN ('',' ','.',',',';','(','-')`,
      );
    } else
      rules.push(
        "lower(trim(firm_individual))=ANY(" +
          bind(
            profile
              ? scope === "verified"
                ? profile.all
                : profile.company
              : [p.firm.toLowerCase()],
          ) +
          "::text[])",
      );
  }
  const actions = query.askKind ? query.askKind === "actions" : p.allActions;
  if (!actions) {
    // Match the annual FCA report, not related news or court sentences.
    const excluded = bind([...FCA_COURT_OUTCOME_SOURCE_PATHS]);
    rules.push(`(CASE WHEN regulator='FCA' THEN trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE
 AND rtrim(split_part(split_part(lower(coalesce(source_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 AND rtrim(split_part(split_part(lower(coalesce(notice_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 ELSE breach_categories ? 'MONETARY_PENALTY'
 OR (trusted_amount_gbp>0 AND summary ~* '(pays|paid|agreed to pay) (a )?[$£€][0-9.,]+ (million |billion |thousand )?penalty')
 OR (regulator='BaFin' AND summary ~* 'Geldbuß(en|e).{0,120}(Euro|EUR)')
 OR (concat_ws(' ',breach_type,breach_categories::text,summary) ~* 'fine|penalt|monetary.sanction|penalis|penaliz' AND coalesce(summary,'') !~* 'any fine (is|are) not|fine (is|was) not confirmed' AND ${enforcementFinesOnlyPredicate()}) END)`);
  }
  let source = "public.all_regulatory_fines_trusted";
  if (p.controlCodes.length) {
    const start = params.length + 1;
    params.push(p.controlCodes, CONTROL_TAXONOMY_VERSION, [
      ...PUBLIC_REGULATOR_CODES,
    ]);
    source = buildControlCandidateCaseSourceSql({
      controlCodesParameter: start,
      taxonomyVersionParameter: start + 1,
      regulatorCodesParameter: start + 2,
      alias: "c",
    });
  }
  const offset = bind(
    Math.min(Math.max(parseInt(query.askPage) || 1, 1), 10000) * 20 - 20,
  );
  const buckets = (
    label: string,
    limit: number,
    sort = p.byValue ? "total DESC,n DESC,label" : "n DESC,total DESC,label",
  ) =>
    `(SELECT coalesce(json_agg(b),'[]') FROM (SELECT ${label} label,count(*)::int n,coalesce(sum(amount),0) total FROM cases GROUP BY 1 ORDER BY ${sort} LIMIT ${limit}) b)`;
  // The Fed's May 2017 notice says $41 million, not $41. Its July 2023
  // announcement matches a second entry dated 2024. Hold the suspect entry
  // until reviewed, without altering the canonical records.
  const text = `WITH base AS MATERIALIZED (
 SELECT DISTINCT ON (regulator,coalesce(public_case_id::text,id::text))
 coalesce(public_case_id::text,id::text) id,regulator,firm_individual firm,date_issued::date AS day,year_issued,
 coalesce(nullif(notice_url,''),source_url) url, left(summary,380) reason,
 CASE WHEN jsonb_typeof(breach_categories)='array' THEN breach_categories ELSE '[]'::jsonb END topics,
 CASE WHEN public_case_id::text='cd4b2a73-d88c-480c-b85b-7438229f3c37' AND trusted_amount_gbp=31.98 THEN 'Amount excluded: the US notice reports $41 million.' END warning,
 CASE WHEN trusted_amount_gbp>0 AND NOT coalesce(requires_amount_review,false)
 AND NOT (coalesce(public_case_id::text,'')='cd4b2a73-d88c-480c-b85b-7438229f3c37' AND trusted_amount_gbp=31.98) THEN trusted_amount_gbp END amount,
 coalesce(public_case_id::text='0ac07e21-63d8-4050-8d32-a57698306c46' AND year_issued=2024,false) held
 FROM ${source} WHERE ${rules.join(" AND ")}
 ORDER BY regulator,coalesce(public_case_id::text,id::text),canonical_case_id,id
 ), cases AS MATERIALIZED (SELECT * FROM base WHERE NOT held ${p.minimum ? "AND amount>" + bind(p.minimum) : ""})
 SELECT json_build_object('n',count(*),'priced',count(amount),'total',coalesce(sum(amount),0),
 'companyCount',${profile && scope === "verified" ? "(SELECT count(*) FROM cases WHERE lower(trim(firm))=ANY(" + bind(profile.company) + "::text[]))" : "NULL::int"},
 'largest',(SELECT row_to_json(l) FROM (SELECT day,regulator,firm,amount,url FROM cases WHERE amount IS NOT NULL ORDER BY amount DESC,day DESC NULLS LAST,regulator,id LIMIT 1) l),
 'held',(SELECT count(*) FROM base WHERE held),
 'regulators',${buckets("regulator", 65)},'years',${buckets("year_issued::text", 100, "label DESC")},
 'names',${p.firm ? buckets("firm", 60) : "'[]'::json"},
 'themes',(SELECT coalesce(json_agg(t),'[]') FROM (SELECT label,count(*)::int n,coalesce(sum(amount),0) total FROM cases CROSS JOIN LATERAL (SELECT DISTINCT value label FROM jsonb_array_elements_text(topics)) labels WHERE label NOT IN ('SUPERVISORY_SANCTION','MONETARY_PENALTY','MONETARY_SANCTION','NON_MONETARY_ORDER','ENFORCEMENT_ORDER','ENFORCEMENT_ACTION','ENFORCEMENT','PROHIBITION','INDIVIDUAL_PROHIBITION','CEASE_AND_DESIST','DECISION_NOTICE','SETTLEMENT_NOTICE','WRITTEN_AGREEMENT','DISCIPLINARY_ACTION','DISCIPLINARY_OUTCOME','DISCIPLINARY_SANCTION','HEARING_PANEL','SRO_ENFORCEMENT','PUBLIC_CENSURE','PUBLIC_STATEMENT','CRIMINAL_ACTION','APPEAL_OUTCOME','INJUNCTION','RESTITUTION','FINDING','SERIOUS','VERY_SERIOUS','OTHER','OTHER / NOT CLASSIFIED','SEC_ENFORCEMENT') GROUP BY label ORDER BY n DESC,label LIMIT 6)t),
 'records',(SELECT coalesce(json_agg(r),'[]') FROM (SELECT id,firm,day,amount,regulator,url,reason,warning FROM cases ORDER BY ${p.byValue ? "amount DESC NULLS LAST," : ""}day DESC NULLS LAST,regulator,id LIMIT 20 OFFSET ${offset}) r)) answer FROM cases`;
  return { text, params, controls: p.controlCodes.length > 0 };
}
