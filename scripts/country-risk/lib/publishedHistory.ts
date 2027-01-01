import { createHash } from "node:crypto";
import type { ClientBase } from "pg";
import { COUNTRY_RISK_V3_PILLAR_WEIGHTS, type CountryRiskV3Result } from "../../../src/data/countryRiskV3.js";
import { getCurrentFatfAssessment } from "../../../src/data/fatfAssessmentV4.js";
import { getCurrentGovernanceDimensions } from "../../../src/data/governanceV4.js";
import { countryRiskSourcesForMethodology } from "../../../src/data/countryRiskSources.js";
import { EU_HIGH_RISK_LIST, EU_HIGH_RISK_CHECKED_AT, EU_HIGH_RISK_SOURCE_URL } from "../../../src/data/euHighRiskList.js";
import { getApprovedSanctionsCoverage } from "../../../src/data/sanctionsApprovedData.js";
import { publishedSnapshot } from "./publishedSnapshot.js";

const sourceId = "regactions-published-ratings";
const definition = {
  weights: COUNTRY_RISK_V3_PILLAR_WEIGHTS,
  provisionalWeights: { effectiveness: 0.45, safeguards: 0.20, governance: 0.35 },
  bands: { moderate: 3.8, high: 5, "very-high": 7 },
  rounding: "Nearest tenth, half up, before minimums. Provisional ratings cannot be Lower.",
  treatment: "Controls policy 1.1.0: recommendations retain at least the checks from publication 4.1.0 (30 December 2026), except six territories released on 2 January 2027; legal and customer-specific checks apply separately.",
  minimum: "Highest applicable reviewed minimum after rounding. Restrictions are not additive. FATF increased monitoring sets 5.0 and call for action 8.0.",
  estimated: "A dependent territory with an assessment and no World Bank figures takes the weakest governance and stability figures among its parent and the parent's territories, with full-rating weights. Marked estimated and provisional.",
  listing: "A FATF listing standing in for missing assessment grades is not used where it would lower the result.",
  incomplete: "Retained provisional calculation; effective weights and limitations stored per country.",
};

function evidenceFor(row: CountryRiskV3Result) {
  const { iso2, pillars: p, minimumScore, overlays } = row;
  const sources = countryRiskSourcesForMethodology("v3", new Date(row.asOf), iso2);
  const contribution = (...parts: Array<typeof p.effectiveness>) => {
    const used = parts.filter(part => part.contribution !== null);
    return used.length ? Number(used.reduce((sum, part) => sum + (part.score ?? 0) * part.appliedWeight, 0).toFixed(6)) : null;
  };
  // Existing FK families. Store the exact named factors and vintage, not a V2 reinterpretation.
  return [
    { iso2, pillar: "aml", contribution: contribution(p.effectiveness, p.safeguards, p.icrg),
      evidence: {
        sources: sources.filter(s => s.id.startsWith("fatf-")),
        assessment: getCurrentFatfAssessment(iso2) ?? null, listing: overlays.fatf,
        effectiveness: p.effectiveness, safeguards: p.safeguards, icrg: p.icrg,
        sensitivity: row.sensitivity, resultKind: row.resultKind,
      } },
    { iso2, pillar: "governance", contribution: contribution(p.governance, p.stability),
      evidence: {
        source: sources.find(s => s.id === "world-bank-wgi"), dimensions: getCurrentGovernanceDimensions(iso2) ?? null,
        governance: p.governance, stability: p.stability,
      } },
    { iso2, pillar: "sanctions", contribution: null,
      evidence: {
        source: sources.find(s => s.id === "sanctions-regimes"), sanctions: overlays.sanctions,
        coverage: getApprovedSanctionsCoverage(iso2), underlyingScore: row.underlyingScore, minimumScore,
        eu: { listedFrom: EU_HIGH_RISK_LIST[iso2] ?? null, checkedAt: EU_HIGH_RISK_CHECKED_AT, url: EU_HIGH_RISK_SOURCE_URL },
      } },
  ];
}

export function historyPayload() {
  const { version, date, rows } = publishedSnapshot();
  const scores = rows.map(row => ({
    iso2: row.iso2, score: row.score, band: row.band, publication_status: row.status,
    confidence: row.confidence, pillars: row.pillars, arithmetic: row.arithmetic,
    floors: row.minimumScore ? [row.minimumScore] : [], limiting_reasons: row.limitingReasons,
  }));
  const evidence = rows.flatMap(evidenceFor);
  const payload = { version, date, definition, scores, evidence };
  return { ...payload, hash: createHash("sha256").update(JSON.stringify(payload)).digest("hex") };
}

type Payload = ReturnType<typeof historyPayload>;
const check = (ok: boolean, why: string) => { if (!ok) throw new Error(why); };

// Both first write and retry compare actual database contents, including every JSON field.
export async function verifyHistory(db: ClientBase, data: Payload) {
  const run = await db.query(`
    SELECT r.id, r.code_commit, r.completed_at, s.id AS source_id
    FROM country_risk_score_runs r
    JOIN country_risk_methodologies m ON r.methodology_version=m.version
    JOIN country_risk_source_runs s ON s.id=(r.input_source_runs->>'sourceRunId')::bigint
    WHERE r.run_hash=$1 AND r.methodology_version=$2 AND r.status='succeeded'
      AND r.completed_at IS NOT NULL AND r.input_source_runs->>'publishedDate'=$3
      AND s.source_id=$4 AND s.status='succeeded' AND s.sha256=$1 AND s.effective_at=$3
      AND s.metadata->>'commit'=r.code_commit AND s.parser_version=$2
      AND s.source_url='https://github.com/MEMAtest/fca-fines-dashboard/blob/'||r.code_commit||'/src/data/scoreSnapshots.json'
      AND s.record_count=218 AND m.definition=$5::jsonb AND m.status='live'`,
    [data.hash, data.version, data.date, sourceId, JSON.stringify(data.definition)]);
  check(run.rowCount === 1, "Missing, incomplete or inconsistent publication");
  const { id, source_id } = run.rows[0];
  const result = await db.query(`
    SELECT (SELECT jsonb_agg(to_jsonb(s)-'score_run_id'-'created_at' ORDER BY s.iso2 COLLATE "C")
            FROM country_risk_scores s WHERE s.score_run_id=$1) = $2::jsonb AS scores,
      (SELECT count(*) FROM country_risk_score_evidence WHERE score_run_id=$1) AS linked,
      (SELECT count(*) FROM country_risk_indicator_values WHERE source_run_id=$3) AS indicators,
      (SELECT count(*) FROM country_risk_score_evidence e
       JOIN country_risk_indicator_values v ON v.id=e.indicator_value_id AND v.iso2=e.iso2
       JOIN jsonb_to_recordset($4::jsonb) AS t(iso2 text,pillar text,contribution numeric,evidence jsonb)
         ON e.iso2=t.iso2 AND e.pillar=t.pillar AND v.indicator_key='published.'||t.pillar
       WHERE e.score_run_id=$1 AND v.source_run_id=$3 AND e.contribution IS NOT DISTINCT FROM t.contribution
         AND v.effective_at=$5 AND v.evidence_url=$6 AND v.evidence=t.evidence) AS matched`,
    [id, JSON.stringify(data.scores), source_id, JSON.stringify(data.evidence), data.date,
      'https://github.com/MEMAtest/fca-fines-dashboard/blob/' + run.rows[0].code_commit + '/src/data/scoreSnapshots.json']);
  const { scores, linked, indicators, matched } = result.rows[0];
  check(scores === true && [linked, indicators, matched].every(n => Number(n) === 654),
    "Readback mismatch: expected 218 exact scores and 654 evidence links");
  return { ...run.rows[0], scores: 218, evidence: 654, hash: data.hash };
}

export async function recordHistory(db: ClientBase, commit: string, mode: "apply" | "rollback") {
  check(/^[a-f0-9]{40}$/.test(commit), "Expected an exact release commit");
  const data = historyPayload();
  check(data.version === "4.3.0" && data.scores.length === 218 && data.evidence.length === 654,
    "Unexpected publication contract");
  const url = "https://github.com/MEMAtest/fca-fines-dashboard/blob/" + commit + "/src/data/scoreSnapshots.json";
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query("SET LOCAL statement_timeout='30s'");
    await db.query("SET LOCAL search_path=public");
    await db.query("SELECT pg_advisory_xact_lock(418214, 41)");
    const existing = await db.query(`
      SELECT run_hash FROM country_risk_score_runs
      WHERE methodology_version=$1 AND (run_hash=$2 OR input_source_runs->>'publishedDate'>=$3)
      ORDER BY id DESC LIMIT 2`, [data.version, data.hash, data.date]);
    const created = existing.rows.length === 0;
    if (created) {
      // Existing approvals and earlier snapshots belong to their own releases; never update them.
      await db.query(`INSERT INTO country_risk_methodologies(version,status,definition,validation_report_url)
        VALUES ($1,'live',$2::jsonb,$3) ON CONFLICT(version) DO NOTHING`,
        [data.version, JSON.stringify(data.definition), "https://regactions.com/countries/methodology"]);
      // This is a record of a publication, not a new source fetch or legal review.
      const source = await db.query(`
        INSERT INTO country_risk_source_runs(source_id,status,source_url,effective_at,sha256,parser_version,record_count,metadata)
        VALUES ($1,'succeeded',$2,$3,$4,$5,218,$6::jsonb) RETURNING id`,
        [sourceId, url, data.date, data.hash, data.version,
          JSON.stringify({ commit, digestOf: "published rating payload including evidence", externalRefresh: false })]);
      const sourceRunId = source.rows[0].id;
      const run = await db.query(`
        INSERT INTO country_risk_score_runs(methodology_version,status,input_source_runs,code_commit,run_hash)
        VALUES ($1,'running',$2::jsonb,$3,$4) RETURNING id`,
        [data.version, JSON.stringify({ sourceRunId, publishedDate: data.date }), commit, data.hash]);
      const id = run.rows[0].id;
      await db.query(`
        INSERT INTO country_risk_scores(score_run_id,iso2,score,band,publication_status,confidence,pillars,floors,limiting_reasons,arithmetic)
        SELECT $1,t.* FROM jsonb_to_recordset($2::jsonb) AS t(iso2 text,score numeric,band text,publication_status text,
          confidence text,pillars jsonb,floors jsonb,limiting_reasons jsonb,arithmetic text)`, [id, JSON.stringify(data.scores)]);
      await db.query(`
        WITH payload AS (
          SELECT * FROM jsonb_to_recordset($1::jsonb) AS t(iso2 text,pillar text,contribution numeric,evidence jsonb)
        ), inserted AS (
          INSERT INTO country_risk_indicator_values(source_run_id,iso2,indicator_key,effective_at,evidence_url,evidence)
          SELECT $2,iso2,'published.'||pillar,$3,$4,evidence FROM payload RETURNING id,iso2,indicator_key
        )
        INSERT INTO country_risk_score_evidence(score_run_id,iso2,indicator_value_id,pillar,contribution)
        SELECT $5,p.iso2,v.id,p.pillar,p.contribution FROM payload p
        JOIN inserted v ON v.iso2=p.iso2 AND v.indicator_key='published.'||p.pillar`,
        [JSON.stringify(data.evidence), sourceRunId, data.date, url, id]);
      await db.query("UPDATE country_risk_score_runs SET status='succeeded',completed_at=clock_timestamp() WHERE id=$1 AND status='running'", [id]);
    } else {
      check(existing.rows.length === 1 && existing.rows[0].run_hash === data.hash,
        "Conflicting or newer published snapshot. Do not overwrite history.");
    }
    const info = await verifyHistory(db, data);
    await db.query(mode === "apply" ? "COMMIT" : "ROLLBACK");
    return { ...info, created: created && mode === "apply", mode };
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  }
}
