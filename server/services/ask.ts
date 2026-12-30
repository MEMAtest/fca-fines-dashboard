import { FCA_COURT_OUTCOME_SOURCE_PATHS } from "../../src/data/fcaFineReportScope.js";
import { PUBLIC_REGULATOR_CODES } from "../../src/data/regulatorCoverage.js";
import { relationship } from "../../src/data/askRelationships.js";
import { parseAsk, regionCountries, topicLabels, UNTHEMED } from "../../src/data/ask.js";
import { describe } from "../../src/data/askDialogue.js";
import type { NameIndex } from "../../src/data/askNames.js";
import { buildControlCandidateCaseSourceSql } from "./controlDiscoverySql.js";
import { CONTROL_TAXONOMY_VERSION } from "../../src/data/controlTaxonomy.js";
import { NON_THEME_CATEGORIES } from "../../src/utils/labelConversion.js";
import { mayBeInSql, sectorIsSql, sectorSql } from "./sectorSql.js";
import { OUTCOME_SQL } from "./askOutcomeSql.js";
import { isOutcome } from "../../src/data/askOutcomes.js";
import { ASK_REGULATOR_CODES, BANK_OF_ENGLAND } from "../../src/data/askRegulators.js";
import { FINE_BY_SOURCE_SQL, ON_OFFICER_SQL, PARTY_SQL, REPEATED_NOTICE_SQL } from "./askFineSource.js";
import { FINE_WORDING_IDS_SQL, FINE_WORDING_SQL } from "./fineWordingIndex.js";

// “Mexico” finds “México”: the same letters are swapped in the search and in the records.
const ACCENTED = "áàâãäåçéèêëíìîïñóòôõöúùûüýžšőűčřěğışł";
const PLAIN = "aaaaaaceeeeiiiinooooouuuuyzsoucregisl";
const unaccented = (text: string) => [...text.toLowerCase()].map((letter) => PLAIN[ACCENTED.indexOf(letter)] ?? letter).join("");

const UNDER_APPEAL_NOTE = "This fine is still being appealed, so we leave it out of the totals.";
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
      bind(p.codes.length ? p.codes : ASK_REGULATOR_CODES) +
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
    rules.push(sectorIsSql(p.industries, bind(p.industries)));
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
  const kind = query.askKind || (p.allActions ? "actions" : "fines");
  const [outcome, unsure] = kind.split("-");
  if (isOutcome(outcome)) rules.push(OUTCOME_SQL[outcome][unsure ? "words" : "sure"]);
  else if (kind !== "actions") {
    // One firm has few records, so reading their wording beats fetching every answer.
    const wording = fineIndex && !p.firm && !p.controlCodes.length ? FINE_WORDING_IDS_SQL : FINE_WORDING_SQL;
    // Match the annual FCA report, not related news or court sentences.
    const excluded = bind([...FCA_COURT_OUTCOME_SOURCE_PATHS]);
    rules.push(`(CASE WHEN regulator='FCA' THEN trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE
 AND rtrim(split_part(split_part(lower(coalesce(source_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 AND rtrim(split_part(split_part(lower(coalesce(notice_url,'')),'?',1),'#',1),'/') <> ALL(${excluded}::text[])
 WHEN regulator IN ('ICO','CMA','PSR','TPR','SRA') THEN breach_categories ? 'MONETARY_PENALTY'
 WHEN regulator IN ('FRC','OFSI') THEN trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE
 ELSE breach_categories ? 'MONETARY_PENALTY'
 OR (regulator='PRA' AND trusted_amount_gbp>0)
 OR ${FINE_BY_SOURCE_SQL}
 OR (regulator='SEC' AND trusted_amount_gbp>0 AND amount_quality='verified_override')
 OR (trusted_amount_gbp>0 AND summary ~* '(pays|paid|agreed to pay) (a )?[$£€][0-9.,]+ (million |billion |thousand )?penalty')
 OR ${wording} END)`);
    // "Has X been fined?" is about X, not the person who ran it.
    if (p.firm) rules.push("NOT coalesce(" + ON_OFFICER_SQL + ",false)");
  }
  if (!p.controlCodes.length) rules.push(REPEATED_NOTICE_SQL);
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
  const size = query.askRecords ? Math.min(Math.max(parseInt(query.askLimit) || 20, 1), 100) : 20;
  const offset = bind(
    (Math.min(Math.max(parseInt(query.askPage) || 1, 1), 10000) - 1) * size,
  );
  // Narrow the evidence list to one bar of a chart, or to words typed over it. The answer itself is unchanged.
  const picked: string[] = [];
  // Working out the type of firm costs time, so records are only labelled when it is shown or searched.
  const bySector = !query.askRecords || !!query.askSector;
  if (query.askRecords) {
    if (query.askRegulator) picked.push("regulator=" + bind(query.askRegulator));
    if (query.askOnYear) {
      if (!/^\d{4}$/.test(query.askOnYear)) return null;
      picked.push("year_issued=" + bind(Number(query.askOnYear)) + "::int");
    }
    if (query.askTheme) picked.push(query.askTheme === UNTHEMED
      ? `NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(topics) v WHERE v <> ALL(${bind([...NON_THEME_CATEGORIES])}::text[]))`
      : "topics ? " + bind(query.askTheme) + "::text");
    if (query.askSector) {
      picked.push("sector=" + bind(query.askSector.slice(0, 80)));
      // Rule out most records before their industry is worked out, or this takes eight seconds.
      const quick = mayBeInSql([query.askSector]);
      if (quick) rules.push(quick);
    }
    if (query.askName) picked.push("lower(trim(firm))=lower(trim(" + bind(query.askName.slice(0, 300)) + "::text))");
    if (query.askFind?.trim()) picked.push("position(" + bind(unaccented(query.askFind.trim().slice(0, 120))) + "::text in translate(lower(concat_ws(' ',firm,regulator,headline,reason,day::text)),'" + ACCENTED + "','" + PLAIN + "'))>0");
  }
  const byAmount = query.askRecords ? query.askSort === "amount" : p.byValue;
  const buckets = (
    label: string,
    limit: number,
    sort = p.byValue ? "total DESC,n DESC,label" : "n DESC,total DESC,label",
    by = "1",
    where = "",
  ) =>
    // The leaders by count and by amount, so either way of ranking them is right.
    `(SELECT coalesce(json_agg(b),'[]') FROM (SELECT label,n,total FROM (SELECT *,row_number() OVER (ORDER BY n DESC,total DESC,label) most,row_number() OVER (ORDER BY total DESC,n DESC,label) highest
 FROM (SELECT ${label} label,count(*)::int n,coalesce(sum(amount),0) total FROM cases ${where} GROUP BY ${by}) g) s WHERE most<=${limit} OR highest<=${limit} ORDER BY ${sort}) b)`;
  const records = (from: string) =>
    `(SELECT coalesce(json_agg(r),'[]') FROM (SELECT id,firm,day,amount,regulator,url,reason,headline,topics,warning FROM ${from} ORDER BY ${byAmount ? "amount DESC NULLS LAST," : ""}day DESC NULLS LAST,regulator,id LIMIT ${size} OFFSET ${offset}) r)`;
  /** Only the records behind part of an answer. */
  const evidence = () => `, picked AS (SELECT * FROM cases${picked.length ? " WHERE " + picked.join(" AND ") : ""})
 SELECT json_build_object('n',count(*),'records',${records("picked")}) answer FROM picked`;
  const overview = () => {
    const themeless = bind([...NON_THEME_CATEGORIES]);
    return ` SELECT json_build_object('n',count(*),'priced',count(amount),'total',coalesce(sum(amount),0),
 'companyCount',${profile && scope === "verified" ? "(SELECT count(*) FROM cases WHERE lower(trim(firm))=ANY(" + bind(profile.company) + "::text[]))" : "NULL::int"},
 'largest',(SELECT row_to_json(l) FROM (SELECT day,regulator,firm,amount,url,reason,headline,topics FROM cases WHERE amount IS NOT NULL ORDER BY (firm ~* '^unnamed'),amount DESC,day DESC NULLS LAST,regulator,id LIMIT 1) l),
 'highest',max(amount),
 'latest',max(day) FILTER (WHERE year_issued>1900),
 'sharing',${p.firm ? "(SELECT coalesce(sum(same),0)::int FROM (SELECT count(*) same FROM cases WHERE amount IS NOT NULL AND year_issued>1900 GROUP BY regulator,day,amount HAVING count(*)>1) s)" : "0"},
 'appealed',count(*) FILTER (WHERE warning='${UNDER_APPEAL_NOTE}'),
 'nameCount',count(DISTINCT lower(trim(firm))) FILTER (WHERE firm !~* '^(unnamed|unknown|not named)'),
 'repeats',${p.firm ? "(SELECT coalesce(sum(same-1),0)::int FROM (SELECT count(*) same FROM cases WHERE amount IS NOT NULL AND year_issued>1900 GROUP BY regulator,day,amount) s)" : "0"},
 'unthemed',(SELECT count(*) FROM cases c WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(c.topics) v WHERE v <> ALL(${themeless}::text[]))),
 'held',(SELECT count(*) FROM base WHERE held),
 'regulators',${buckets("regulator", ASK_REGULATOR_CODES.length)},'years',${buckets("year_issued::text", 100, "label DESC")},
 'sectors',${buckets("sector", 40)},
 'names',${buckets("max(firm)", p.firm ? 60 : 12, undefined, "lower(trim(firm))", p.firm ? "" : "WHERE firm !~* '^(unnamed|unknown|not named)'")},
 'themes',(SELECT coalesce(json_agg(t),'[]') FROM (SELECT label,count(*)::int n,coalesce(sum(amount),0) total FROM cases CROSS JOIN LATERAL (SELECT DISTINCT value label FROM jsonb_array_elements_text(topics)) labels WHERE label <> ALL(${themeless}::text[]) GROUP BY label ORDER BY n DESC,label)t),
 'records',${records("cases")}) answer FROM cases`;
  };
  const amounts = (p.minimum ? (p.atLeast ? "AND amount>=" : "AND amount>") + bind(p.minimum) : "") + (p.maximum ? " AND amount<=" + bind(p.maximum) : "");
  const answer = query.askRecords ? evidence() : overview();
  // The Fed's May 2017 notice says $41 million, not $41. Its July 2023
  // announcement matches a second entry dated 2024. Hold the suspect entry
  // until reviewed, without altering the canonical records.
  const text = `WITH base AS MATERIALIZED (
 SELECT DISTINCT ON (regulator,coalesce(public_case_id::text,id::text))
 coalesce(public_case_id::text,id::text) id,CASE WHEN regulator='PRA' THEN '${BANK_OF_ENGLAND}' ELSE regulator END regulator,${PARTY_SQL} firm,date_issued::date AS day,year_issued,
 ${bySector ? sectorSql : "NULL::text"} sector,coalesce(nullif(notice_url,''),source_url) url, left(summary,${isOutcome(outcome) ? 4000 : 900}) reason, left(breach_type,200) headline,
 CASE WHEN jsonb_typeof(breach_categories) IS DISTINCT FROM 'array' THEN '[]'::jsonb
 WHEN breach_categories ?| ARRAY['SYSTEMS_CONTROLS','INSIDER_DEALING','AUTHORISATION'] THEN replace(replace(replace(breach_categories::text,'"SYSTEMS_CONTROLS"','"SYSTEMS_AND_CONTROLS"'),'"INSIDER_DEALING"','"INSIDER_TRADING"'),'"AUTHORISATION"','"AUTHORIZATION"')::jsonb
 ELSE breach_categories END topics,
 CASE WHEN public_case_id::text='cd4b2a73-d88c-480c-b85b-7438229f3c37' AND trusted_amount_gbp=31.98 THEN 'Amount excluded: the US notice reports $41 million.'
 WHEN regulator='CMA' AND summary LIKE '%still being appealed%' THEN '${UNDER_APPEAL_NOTE}'
 WHEN regulator='FINFSA' AND breach_type ~* 'conditional fine' THEN 'A conditional fine: it became payable because an order was not followed.' END warning,
 CASE WHEN trusted_amount_gbp>0 AND NOT coalesce(requires_amount_review,false)
 AND NOT (coalesce(public_case_id::text,'')='cd4b2a73-d88c-480c-b85b-7438229f3c37' AND trusted_amount_gbp=31.98) THEN trusted_amount_gbp END amount,
 coalesce(public_case_id::text='0ac07e21-63d8-4050-8d32-a57698306c46' AND year_issued=2024,false) held
 FROM ${source} WHERE ${rules.join(" AND ")}
 ORDER BY regulator,coalesce(public_case_id::text,id::text),canonical_case_id,id
 ), cases AS MATERIALIZED (SELECT * FROM base WHERE NOT held ${amounts})
${answer}`;
  return { text, params, controls: p.controlCodes.length > 0 };
}

/** For the fines of a firm or a regulator, the same question over every action: some notices do not clearly state a fine. */
export function everyAction(query: Record<string, string>) {
  const p = parseAsk(query.ask);
  if (p.error || !(p.firm || p.codes.length === 1) || p.controlCodes.length || p.minimum || p.maximum || (query.askKind ? query.askKind !== "fines" : p.allActions)) return null;
  return { ...query, askKind: "actions", askRecords: "1", askLimit: "1", askPage: "1" };
}

/**
 * Before saying that no record for a firm mentions a ban, look again without the
 * year, place and topic, and for any wording to do with bans.
 */
export function outcomeElsewhere(query: Record<string, string>, wider: Record<string, string>) {
  if (!isOutcome(query.askKind)) return null;
  return { same: { ...query, ...wider, askKind: query.askKind }, words: { ...query, ...wider, askKind: query.askKind + "-words" } };
}

/** The same firm with every other filter removed, or null when nothing was filtered. */
export function widerQuestion(query: Record<string, string>) {
  const p = parseAsk(query.ask);
  const filtered = p.codes.length || p.countries.length || p.years.length || p.topics.length || p.industries.length || p.controlCodes.length || p.minimum || p.maximum || Number(query.askYear) || (query.askKind ? query.askKind !== "actions" : !p.allActions);
  if (p.error || !p.firm || !filtered) return null;
  return { ask: describe({ ...p, codes: [], countries: [], years: [], topics: [], industries: [], controlCodes: [], minimum: 0, maximum: 0, allActions: true }), askYear: "", askKind: "actions", askPage: "1" };
}
