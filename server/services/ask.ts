import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
import { relationship } from "../../src/data/askRelationships.js";
import { parseAsk, regionCountries, topicLabels } from "../../src/data/ask.js";
import { describe } from "../../src/data/askDialogue.js";
import type { NameIndex } from "../../src/data/askNames.js";
import { buildControlCandidateCaseSourceSql } from "./controlDiscoverySql.js";
import { CONTROL_TAXONOMY_VERSION } from "../../src/data/controlTaxonomy.js";
import { sectorSql } from "./sectorSql.js";
import { FINE_WORDING_IDS_SQL, FINE_WORDING_SQL } from "./fineWordingIndex.js";

// Read-only, bounded answers. Never count a mention of the company in a summary.
// Use the same public IDs for every breakdown and every evidence page.
export function askQuery(query: Record<string, string>, index?: NameIndex, fineIndex = false) {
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
    rules.push("country_code = ANY(" + bind([...new Set(p.countries.flatMap(regionCountries))]) + "::text[])");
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
  // TSB Bank of Lomira, Wisconsin is not the British TSB.
  if (/^tsb\b/i.test(p.firm) && !p.codes.length && !p.countries.length) rules.push("regulator <> 'FDIC'");
  if (p.topics.length)
    rules.push("breach_categories ?| " + bind(p.topics.flatMap(topicLabels)) + "::text[]");
  let named = "";
  const profile = relationship(p.firm);
  const scope = query.askScope || (p.group ? "verified" : "company");
  if (scope === "verified" && !profile) return null;
  const group = scope === "group";
  if (p.firm) {
    // Every recorded spelling of the name, or every name that starts with it.
    const recorded = !index || scope === "verified" ? [] : group
      ? index.raws(profile?.family.brand ?? p.firm, "group")
      : [...new Set([...(profile?.company ?? []), ...(profile?.company ?? [p.firm]).flatMap((name) => index.raws(name, "company"))])];
    if (recorded.length) {
      named = "lower(trim(firm_individual))=ANY(" + bind(recorded) + "::text[])";
      rules.push(named);
    }
    else if (group) {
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
    // One firm has few records, so reading their wording beats fetching every answer.
    const wording = fineIndex && !p.firm && !p.controlCodes.length ? FINE_WORDING_IDS_SQL : FINE_WORDING_SQL;
    // Match the annual FCA report, not related news or court sentences.
    const excluded = bind([...FCA_COURT_OUTCOME_SOURCE_PATHS]);
    rules.push(`(CASE WHEN regulator='FCA' THEN trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE
 AND rtrim(split_part(split_part(lower(coalesce(source_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 AND rtrim(split_part(split_part(lower(coalesce(notice_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 ELSE breach_categories ? 'MONETARY_PENALTY'
 OR (regulator='SEC' AND trusted_amount_gbp>0 AND amount_quality='verified_override')
 OR (trusted_amount_gbp>0 AND summary ~* '(pays|paid|agreed to pay) (a )?[$£€][0-9.,]+ (million |billion |thousand )?penalty')
 OR ${wording} END)`);
  }
  // Pick out the firm first: the wording checks for fines are slow over every record.
  let source = named ? `(SELECT * FROM public.all_regulatory_fines_trusted WHERE ${named} OFFSET 0) firm_records` : "public.all_regulatory_fines_trusted";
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
    by = "1",
  ) =>
    `(SELECT coalesce(json_agg(b),'[]') FROM (SELECT ${label} label,count(*)::int n,coalesce(sum(amount),0) total FROM cases GROUP BY ${by} ORDER BY ${sort} LIMIT ${limit}) b)`;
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
 ), cases AS MATERIALIZED (SELECT * FROM base WHERE NOT held ${p.minimum ? (p.atLeast ? "AND amount>=" : "AND amount>") + bind(p.minimum) : ""} ${p.maximum ? "AND amount<=" + bind(p.maximum) : ""})
 SELECT json_build_object('n',count(*),'priced',count(amount),'total',coalesce(sum(amount),0),
 'companyCount',${profile && scope === "verified" ? "(SELECT count(*) FROM cases WHERE lower(trim(firm))=ANY(" + bind(profile.company) + "::text[]))" : "NULL::int"},
 'largest',(SELECT row_to_json(l) FROM (SELECT day,regulator,firm,amount,url FROM cases WHERE amount IS NOT NULL ORDER BY (firm ~* '^unnamed'),amount DESC,day DESC NULLS LAST,regulator,id LIMIT 1) l),
 'held',(SELECT count(*) FROM base WHERE held),
 'regulators',${buckets("regulator", 65)},'years',${buckets("year_issued::text", 100, "label DESC")},
 'names',${p.firm || query.askWant === "firms" ? buckets("max(firm)", p.firm ? 60 : 12, undefined, "lower(trim(firm))") : "'[]'::json"},
 'themes',(SELECT coalesce(json_agg(t),'[]') FROM (SELECT label,count(*)::int n,coalesce(sum(amount),0) total FROM cases CROSS JOIN LATERAL (SELECT DISTINCT value label FROM jsonb_array_elements_text(topics)) labels WHERE label NOT IN ('SUPERVISORY_SANCTION','MONETARY_PENALTY','MONETARY_SANCTION','NON_MONETARY_ORDER','ENFORCEMENT_ORDER','ENFORCEMENT_ACTION','ENFORCEMENT','PROHIBITION','INDIVIDUAL_PROHIBITION','CEASE_AND_DESIST','DECISION_NOTICE','SETTLEMENT_NOTICE','WRITTEN_AGREEMENT','DISCIPLINARY_ACTION','DISCIPLINARY_OUTCOME','DISCIPLINARY_SANCTION','HEARING_PANEL','SRO_ENFORCEMENT','PUBLIC_CENSURE','PUBLIC_STATEMENT','CRIMINAL_ACTION','APPEAL_OUTCOME','INJUNCTION','RESTITUTION','FINDING','SERIOUS','VERY_SERIOUS','OTHER','OTHER / NOT CLASSIFIED','SEC_ENFORCEMENT') GROUP BY label ORDER BY n DESC,label LIMIT 6)t),
 'records',(SELECT coalesce(json_agg(r),'[]') FROM (SELECT id,firm,day,amount,regulator,url,reason,warning FROM cases ORDER BY ${p.byValue ? "amount DESC NULLS LAST," : ""}day DESC NULLS LAST,regulator,id LIMIT 20 OFFSET ${offset}) r)) answer FROM cases`;
  return { text, params, controls: p.controlCodes.length > 0 };
}

/** The same firm with every other filter removed, or null when nothing was filtered. */
export function widerQuestion(query: Record<string, string>) {
  const p = parseAsk(query.ask);
  const filtered = p.codes.length || p.countries.length || p.years.length || p.topics.length || p.industries.length || p.controlCodes.length || p.minimum || p.maximum || Number(query.askYear) || (query.askKind ? query.askKind !== "actions" : !p.allActions);
  if (p.error || !p.firm || !filtered) return null;
  return { ask: describe({ ...p, codes: [], countries: [], years: [], topics: [], industries: [], controlCodes: [], minimum: 0, maximum: 0, allActions: true }), askYear: "", askKind: "actions", askPage: "1" };
}
