#!/usr/bin/env npx tsx
/**
 * Apply source-verified amount corrections to the SOURCE tables (compare-and-set:
 * a row is only changed when it still holds the expected wrong amount), plus
 * duplicate-suppression overrides, then refresh the materialised views. Every entry
 * in data/verifiedAmountCorrections.json carries the evidence URL and quote.
 *
 * RUN VIA .github/workflows/verified-amount-corrections.yml (dry run by default;
 * DB host/name guard). Nothing is deleted; content_hash is untouched.
 */
import postgres from "postgres";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { requireExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { convertToEur, convertToGbp } from "../scraper/lib/euFineHelpers.js";
import { refreshViewsStandalone } from "../scraper/lib/refreshViews.js";
import { onlyNew } from "./onlyNew.js";
import { applyAmfSplits, type AmfSplit } from "./amfSplits.js";
import { planSharedAmountRules, type RuleRow } from "./sharedAmountRules.js";

const apply = process.argv.includes("--apply");
/** Leaves the OCC and OSC shared-amount rules for their own run, so a listed correction can go in alone. */
const listedOnly = process.argv.includes("--listed-only");
/** --new-since=origin/main applies only the entries that version of the file lacks: seconds, against 20 minutes for all. */
const newSince = process.argv.find((arg) => arg.startsWith("--new-since="))?.slice("--new-since=".length);
const here = dirname(fileURLToPath(import.meta.url));
const splitData = JSON.parse(readFileSync(join(here, "data", "amfRespondentSplits.json"), "utf8")) as {
  splits: AmfSplit[];
};
const data = JSON.parse(readFileSync(join(here, "data", "verifiedAmountCorrections.json"), "utf8")) as {
  corrections: Array<{ table: "eu_fines" | "uk_enforcement_actions"; id: string; expectedAmount: number | null; newAmount: number | null; currency: string; /** Set when the stored currency is wrong too. */ expectedCurrency?: string; evidenceUrl: string; quote: string }>;
  nameCorrections: Array<{ table: "eu_fines" | "uk_enforcement_actions"; id: string; expectedName: string; newName: string; reason: string; /** Set when the row was stored as an unnamed party. */ category?: string }>;
  quarantines?: Array<{ sourceRowId: string; evidenceUrl: string; reason: string }>;
  /** Open amount reviews resolved by fresh official text (matched figure or a correction above). */
  reviewReleases?: Array<{ sourceRowId: string; evidenceUrl: string; quote: string; reviewedBy?: string; /** A figure read in the regulator's text before the outlier monitor asks: recorded as approved so it is never withheld. */ signOff?: boolean }>;
  suppressions: Array<{ sourceRowId: string; regulator: string; replacementSourceRowId: string | null; reason: string; sourceDeleted?: boolean }>;
  /** Per-URL verified amount overrides: they survive re-ingest because the canonical view joins them by notice URL. */
  amountOverrides?: Array<{ regulator: string; evidenceUrl: string; amount: number | null; currency: string; qualityStatus: "verified_override" | "not_disclosed"; reason: string }>;
  /** A stored record of a real case with the wrong date, notice link or breach. */
  recordRepairs?: Array<{ id: string; regulator: string; expectedDate: string; dateIssued: string; noticeUrl: string; breachType: string; summary: string; reason: string }>;
  /** The subject of a case its regulator no longer lists, so no collection will correct it. */
  subjectCorrections?: Array<{ id: string; regulator: string; expected: string[]; categories: string[]; reason: string }>;
  /** Separately fined respondents named on the same notice as an existing row (the original row is kept). */
  additionalRespondents?: Array<{ originalId: string; regulator?: string; currency?: string; noticeUrl?: string; documentUrl?: string; documentSha256?: string; parts: Array<{ firm: string; category: string; amount: number; quote: string; breachType?: string; breachCategories?: string[]; summary?: string }> }>;
};

if (newSince) {
  // The shared-amount rules need the whole file to know which rows are settled by hand.
  if (!listedOnly) throw new Error("--new-since goes with --listed-only");
  const before = JSON.parse(execFileSync("git", ["show", `${newSince}:scripts/corrections/data/verifiedAmountCorrections.json`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  onlyNew(data as unknown as Record<string, unknown[]>, before);
}

async function main() {
  requireExpectedDbTarget("verified amount corrections");
  const url = resolveConnectionString()!.trim();
  const sql = postgres(url, { max: 1, ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : false });
  let changed = 0;
  const failures: string[] = [];
  try {
    // Confirm the notice and its currency before changing the first party. A single
    // URL override would incorrectly replace all respondents with one figure.
    for (const group of data.additionalRespondents ?? []) {
      if (!group.noticeUrl) continue;
      const original = await sql`SELECT 1 FROM eu_fines WHERE id::text = ${group.originalId}
        AND regulator = ${group.regulator!} AND currency = ${group.currency!} AND final_notice_url = ${group.noticeUrl}
        AND NOT EXISTS (SELECT 1 FROM regulatory_amount_overrides WHERE regulator = ${group.regulator!}
          AND evidence_url = normalise_regulatory_evidence_url(${group.noticeUrl}))`;
      if (original.length !== 1) throw new Error("Respondent notice or override changed");
    }
    for (const c of data.corrections) {
      const amountCol = c.table === "eu_fines" ? "amount" : "amount_original";
      const rows = await sql.unsafe(`SELECT id::text, ${amountCol}::float AS amount, currency FROM ${c.table} WHERE id::text = $1`, [c.id]);
      const row = rows[0] as unknown as { amount: number | null; currency: string } | undefined;
      if (!row) { console.log(JSON.stringify({ id: c.id, status: "missing" })); failures.push(`${c.id}: missing`); continue; }
      const already = c.newAmount === null ? row.amount === null : row.amount !== null && Math.abs(row.amount - c.newAmount) < 0.005;
      if (already) { console.log(JSON.stringify({ id: c.id, status: "already-correct" })); continue; }
      const expected = c.expectedAmount === null ? row.amount === null : row.amount !== null && Math.abs(row.amount - c.expectedAmount) <= 0.005;
      if (!expected || row.currency.toUpperCase() !== (c.expectedCurrency ?? c.currency)) {
        console.log(JSON.stringify({ id: c.id, status: "SKIPPED: stored value is not the expected wrong value", stored: row })); failures.push(`${c.id}: unexpected stored value`); continue;
      }
      const gbp = c.newAmount === null ? null : c.currency === "GBP" ? c.newAmount : convertToGbp(c.newAmount, c.currency);
      const eur = c.newAmount === null ? null : convertToEur(c.newAmount, c.currency);
      console.log(JSON.stringify({ id: c.id, table: c.table, before: row.amount, after: c.newAmount, gbp, eur, evidence: c.evidenceUrl }));
      if (apply) {
        const res = await sql.unsafe(
          `UPDATE ${c.table} SET ${amountCol} = $2, amount_gbp = $3, amount_eur = $4, currency = $6, updated_at = now() WHERE id::text = $1 AND ${amountCol}::float IS NOT DISTINCT FROM $5::float`,
          [c.id, c.newAmount, gbp, eur, c.expectedAmount, c.expectedCurrency ? c.currency : row.currency],
        );
        if (res.count !== 1) { failures.push(`${c.id}: compare-and-set matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    for (const n of data.nameCorrections) {
      console.log(JSON.stringify({ rename: n.id, to: n.newName }));
      const cur = await sql.unsafe(`SELECT firm_individual FROM ${n.table} WHERE id::text = $1`, [n.id]);
      if ((cur[0] as unknown as { firm_individual: string } | undefined)?.firm_individual === n.newName) { console.log(JSON.stringify({ id: n.id, status: "already-renamed" })); continue; }
      if (apply) {
        const res = await sql.unsafe(`UPDATE ${n.table} SET firm_individual = $2, firm_category = COALESCE($4::text, firm_category), updated_at = now() WHERE id::text = $1 AND firm_individual = $3`, [n.id, n.newName, n.expectedName, n.category ?? null]);
        if (res.count !== 1) { failures.push(`${n.id}: rename matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    for (const r of data.recordRepairs ?? []) {
      const cur = await sql.unsafe(`SELECT date_issued::date::text AS day, final_notice_url AS link, coalesce(summary, '') AS summary FROM eu_fines WHERE id::text = $1 AND regulator = $2`, [r.id, r.regulator]);
      const stored = cur[0] as unknown as { day: string; link: string | null; summary: string } | undefined;
      const day = stored?.day;
      console.log(JSON.stringify({ repair: r.id, regulator: r.regulator, storedDate: day ?? null, newDate: r.dateIssued, reason: r.reason }));
      // A repair that keeps the date is there for its link or its text. A read outcome may follow the text.
      if (day === r.dateIssued && (r.dateIssued !== r.expectedDate || (stored?.link === r.noticeUrl && stored.summary.startsWith(r.summary)))) continue;
      if (day !== r.expectedDate) { failures.push(`${r.id}: stored date is not the expected one`); continue; }
      if (apply) {
        const res = await sql.unsafe(
          `UPDATE eu_fines SET date_issued = $3::text::date, year_issued = extract(year FROM $3::text::date)::int, month_issued = extract(month FROM $3::text::date)::int,
                  final_notice_url = $4, breach_type = $5, summary = $6, updated_at = now()
            WHERE id::text = $1 AND date_issued::date = $2::text::date`,
          [r.id, r.expectedDate, r.dateIssued, r.noticeUrl, r.breachType, r.summary],
        );
        if (res.count !== 1) { failures.push(`${r.id}: repair matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    for (const c of data.subjectCorrections ?? []) {
      const [row] = await sql<{ now: string[] }[]>`SELECT breach_categories AS now FROM eu_fines WHERE id::text = ${c.id} AND regulator = ${c.regulator}`;
      console.log(JSON.stringify({ subject: c.id, regulator: c.regulator, stored: row?.now ?? null, after: c.categories, reason: c.reason }));
      if (JSON.stringify(row?.now) === JSON.stringify(c.categories)) continue;
      if (JSON.stringify(row?.now) !== JSON.stringify(c.expected)) { failures.push(`${c.id}: stored subject is not the expected one`); continue; }
      if (apply) await sql`UPDATE eu_fines SET breach_categories = ${sql.json(c.categories)}, updated_at = now() WHERE id::text = ${c.id}`;
      changed++;
    }
    for (const sRow of data.suppressions) {
      const exists = await sql.unsafe(`SELECT 1 FROM public.regulatory_case_suppressions WHERE source_row_id = $1`, [sRow.sourceRowId]);
      const target = await sql.unsafe(`SELECT 1 FROM public.all_regulatory_fines WHERE id = $1`, [sRow.sourceRowId]);
      const replacement = sRow.replacementSourceRowId === null ? [1] : await sql.unsafe(`SELECT 1 FROM public.all_regulatory_fines WHERE id = $1`, [sRow.replacementSourceRowId]);
      console.log(JSON.stringify({ suppress: sRow.sourceRowId, existing: exists.length > 0, rowFound: target.length > 0, replacementFound: replacement.length > 0 }));
      // A retired fixture whose row is already gone keeps its suppression row; that is a pass, not a failure.
      if (!target.length && sRow.sourceDeleted && exists.length > 0) { console.log(JSON.stringify({ suppress: sRow.sourceRowId, status: "source-deleted, suppression kept" })); continue; }
      if (!target.length || !replacement.length) { failures.push(`${sRow.sourceRowId}: row or replacement missing`); continue; }
      if (apply && !exists.length) {
        const res = await sql.unsafe(
          `INSERT INTO public.regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id) VALUES ($1, $2, $3, $4)`,
          [sRow.sourceRowId, sRow.regulator, sRow.reason, sRow.replacementSourceRowId],
        );
        if (res.count !== 1) { failures.push(`${sRow.sourceRowId}: suppression insert matched ${res.count} rows`); continue; }
        changed++;
      }
    }
    // One row per party for AMF decisions that fined several. Reversible: undo = delete the rows with
    // raw_payload.splitFrom and the original's suppression.
    const split = await applyAmfSplits(sql, newSince ? [] : splitData.splits, apply);
    changed += split.changed;
    failures.push(...split.failures);
    // Release open amount reviews whose figure is now verified (or corrected above) from official text.
    for (const r of data.reviewReleases ?? []) {
      const rev = await sql.unsafe(`SELECT review_status FROM public.regulatory_case_amount_reviews WHERE source_row_id = $1`, [r.sourceRowId]);
      const status = (rev[0] as unknown as { review_status: string } | undefined)?.review_status ?? null;
      console.log(JSON.stringify({ releaseReview: r.sourceRowId, currentStatus: status, evidence: r.evidenceUrl }));
      if (status === null && r.signOff) {
        if (apply) {
          const res = await sql.unsafe(
            `INSERT INTO public.regulatory_case_amount_reviews (source_row_id, review_status, reason, evidence_url, reviewed_by, reviewed_at)
             SELECT id, 'approved', 'Read before the outlier monitor asked: ' || $2::text, $3, $4, now() FROM public.all_regulatory_fines WHERE id = $1`,
            [r.sourceRowId, r.quote.slice(0, 460), r.evidenceUrl, r.reviewedBy ?? null],
          );
          if (res.count !== 1) { failures.push(`${r.sourceRowId}: sign-off matched ${res.count} rows`); continue; }
        }
        changed++;
        continue;
      }
      if (status !== "required") continue;
      if (apply) {
        const res = await sql.unsafe(
          `UPDATE public.regulatory_case_amount_reviews SET review_status = 'approved', reason = reason || ' | released: ' || $2::text, evidence_url = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now() WHERE source_row_id = $1 AND review_status = 'required'`,
          [r.sourceRowId, r.quote.slice(0, 500), r.evidenceUrl, r.reviewedBy ?? "fresh-dnb-run"],
        );
        if (res.count !== 1) { failures.push(`${r.sourceRowId}: review release matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    // Verified per-URL overrides (survive re-ingest). Not for multi-respondent notices: the canonical join is by URL.
    for (const o of data.amountOverrides ?? []) {
      const gbp = o.amount === null ? null : o.currency === "GBP" ? o.amount : convertToGbp(o.amount, o.currency);
      const eur = o.amount === null ? null : convertToEur(o.amount, o.currency);
      const cur = await sql.unsafe(
        `SELECT amount_original::float AS amount, quality_status FROM public.regulatory_amount_overrides WHERE regulator = $1 AND evidence_url = public.normalise_regulatory_evidence_url($2)`,
        [o.regulator, o.evidenceUrl],
      );
      const have = cur[0] as unknown as { amount: number | null; quality_status: string } | undefined;
      const same = have && (have.amount ?? null) === (o.amount ?? null) && have.quality_status === o.qualityStatus;
      console.log(JSON.stringify({ override: o.evidenceUrl, amount: o.amount, status: o.qualityStatus, existing: have ?? null, unchanged: !!same }));
      if (same) continue;
      if (apply) {
        const res = await sql.unsafe(
          `INSERT INTO public.regulatory_amount_overrides (regulator, evidence_url, amount_original, currency, amount_gbp, amount_eur, verification_url, reason, verified_at, quality_status)
           VALUES ($1, public.normalise_regulatory_evidence_url($2), $3, $4, $5, $6, $2, $7, now(), $8)
           ON CONFLICT (regulator, evidence_url) DO UPDATE SET amount_original = EXCLUDED.amount_original, currency = EXCLUDED.currency, amount_gbp = EXCLUDED.amount_gbp,
             amount_eur = EXCLUDED.amount_eur, verification_url = EXCLUDED.verification_url, reason = EXCLUDED.reason, verified_at = now(), quality_status = EXCLUDED.quality_status, updated_at = now()`,
          [o.regulator, o.evidenceUrl, o.amount, o.currency, gbp, eur, o.reason, o.qualityStatus],
        );
        if (res.count !== 1) { failures.push(`${o.evidenceUrl}: override upsert matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    // In August 2026 every Indian order was marked "no amount" by machine, until its PDF could be read. It is now
    // read by lib/sebiPenalty.ts, so that placeholder gives way to the penalty found. One set by hand is never touched.
    const read = await sql<{ url: string; amount: number; currency: string; gbp: number; eur: number }[]>`
      SELECT o.evidence_url AS url, min(f.amount)::float AS amount, min(f.currency) AS currency, min(f.amount_gbp)::float AS gbp, min(f.amount_eur)::float AS eur
        FROM public.regulatory_amount_overrides o JOIN eu_fines f ON f.regulator = 'SEBI' AND public.normalise_regulatory_evidence_url(f.final_notice_url) = o.evidence_url
       WHERE o.regulator = 'SEBI' AND o.quality_status = 'not_disclosed' AND o.amount_original IS NULL AND starts_with(o.reason, 'No single explicit monetary sanction') AND f.amount > 0
       GROUP BY 1 HAVING count(DISTINCT f.amount) = 1 AND count(DISTINCT f.currency) = 1`;
    console.log(JSON.stringify({ sebiPenaltiesRead: read.length, amounts: read.map((row) => row.amount).sort((a, b) => b - a) }));
    for (const row of newSince ? [] : read) {
      if (apply) {
        const res = await sql`UPDATE public.regulatory_amount_overrides SET amount_original = ${row.amount}, currency = ${row.currency}, amount_gbp = ${row.gbp}, amount_eur = ${row.eur},
            quality_status = 'derived_explicit', reason = 'Read from the final directions of the official order, where its figures and words agree or a stated total adds up.', verified_at = now(), updated_at = now()
          WHERE regulator = 'SEBI' AND evidence_url = ${row.url} AND quality_status = 'not_disclosed' AND amount_original IS NULL`;
        if (res.count !== 1) { failures.push(`${row.url}: penalty matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    // Further respondents fined on the same notice as an existing row. Reversible: rows carry raw_payload.additionalRespondentOf.
    for (const ar of data.additionalRespondents ?? []) {
      const currency = ar.currency ?? "EUR";
      const regulator = ar.regulator ?? "DNB";
      const orig = await sql.unsafe(`SELECT 1 FROM eu_fines WHERE id::text = $1 AND regulator = $2 AND currency = $3`, [ar.originalId, regulator, currency]);
      if (!orig.length) { failures.push(`${ar.originalId}: additional-respondent source row missing`); continue; }
      for (const part of ar.parts) {
        const hash = `respondent|${ar.originalId}|${part.firm}`;
        const there = await sql.unsafe(`SELECT 1 FROM eu_fines WHERE content_hash = encode(sha256(convert_to($1, 'utf8')), 'hex')`, [hash]);
        console.log(JSON.stringify({ additionalRespondent: part.firm, amount: part.amount, of: ar.originalId, exists: there.length > 0 }));
        if (there.length) continue;
        if (apply) {
          const gbp = convertToGbp(part.amount, currency);
          const eur = convertToEur(part.amount, currency);
          if (gbp == null || eur == null) throw new Error("Missing respondent conversion");
          // Bind the serialized categories as text. A jsonb parameter makes postgres.js encode the JSON a second time.
          const res = await sql.unsafe(
            `INSERT INTO eu_fines (content_hash, regulator, regulator_full_name, country_code, country_name, firm_individual, firm_category, amount, currency, amount_eur, amount_gbp, date_issued, year_issued, month_issued, breach_type, breach_categories, summary, final_notice_url, source_url, raw_payload)
             SELECT encode(sha256(convert_to($2, 'utf8')), 'hex'), o.regulator, o.regulator_full_name, o.country_code, o.country_name, $3::text, $4::text, $5::numeric, o.currency, $8::numeric, $6::numeric, o.date_issued, o.year_issued, o.month_issued,
                    COALESCE($11::text, o.breach_type), COALESCE(($12::text)::jsonb, o.breach_categories),
                    COALESCE($13::text, o.regulator || ' fine of ' || o.currency || ' ' || $5::numeric::text || ' on ' || $3::text || ' (separately fined on the same notice).'), o.final_notice_url, o.source_url,
                    jsonb_build_object('additionalRespondentOf', o.id::text, 'quote', $7::text, 'documentUrl', $9::text, 'documentSha256', $10::text, 'verifiedAt', now())
               FROM eu_fines o WHERE o.id::text = $1
             ON CONFLICT (content_hash) DO NOTHING`,
            [ar.originalId, hash, part.firm, part.category, part.amount, gbp, part.quote, eur, ar.documentUrl ?? null, ar.documentSha256 ?? null,
             part.breachType ?? null, part.breachCategories ? JSON.stringify(part.breachCategories) : null, part.summary ?? null],
          );
          if (res.count !== 1) { failures.push(`${part.firm}: additional respondent insert matched ${res.count} rows`); continue; }
        }
        changed++;
      }
    }
    // Unsupported amounts are withheld by the views through a `required` amount review (released later by
    // approving the review or adding a verified correction). Existing reviews are never overwritten.
    for (const q of data.quarantines ?? []) {
      const row = await sql.unsafe(`SELECT 1 FROM eu_fines WHERE id::text = $1`, [q.sourceRowId]);
      const rev = await sql.unsafe(`SELECT review_status FROM public.regulatory_case_amount_reviews WHERE source_row_id = $1`, [q.sourceRowId]);
      console.log(JSON.stringify({ quarantine: q.sourceRowId, rowFound: row.length > 0, existingReview: (rev[0] as unknown as { review_status: string } | undefined)?.review_status ?? null }));
      if (!row.length) { failures.push(`${q.sourceRowId}: quarantine row missing`); continue; }
      if (rev.length) continue;
      if (apply) {
        const res = await sql.unsafe(`INSERT INTO public.regulatory_case_amount_reviews (source_row_id, review_status, reason, evidence_url) VALUES ($1, 'required', $2, $3)`, [q.sourceRowId, q.reason, q.evidenceUrl]);
        if (res.count !== 1) { failures.push(`${q.sourceRowId}: quarantine insert matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    // DNB orders subject to penalty were summarised as "X fined by DNB for ..."; they are periodic penalty payments.
    const osp = await sql.unsafe(`SELECT count(*)::int AS n FROM eu_fines WHERE regulator = 'DNB' AND summary ~* 'order subject to penalty' AND summary ~* ' fined (?:.{0,20} )?by DNB for '`);
    const ospCount = (osp[0] as unknown as { n: number }).n;
    console.log(JSON.stringify({ dnbOrderSubjectToPenaltySummaries: ospCount }));
    if (apply && !newSince && ospCount > 0) {
      const res = await sql.unsafe(`UPDATE eu_fines SET summary = regexp_replace(summary, '^(.*?) fined (?:.{0,20} )?by DNB for ', '\\1: DNB imposed an order subject to penalty (a periodic penalty payment, not a fine). '), updated_at = now() WHERE regulator = 'DNB' AND summary ~* 'order subject to penalty' AND summary ~* ' fined (?:.{0,20} )?by DNB for '`);
      if (res.count !== ospCount) failures.push(`DNB summary rewrite touched ${res.count} rows, expected ${ospCount}`);
      else changed += res.count;
    }
    // OCC restitution and joint orders, OSC joint sums and stale snapshots (see lib/sharedAmounts.ts).
    const ruleRows = (await sql.unsafe(`SELECT e.id::text AS id, e.regulator, e.firm_individual AS firm, e.raw_payload->>'Institution' AS institution, e.amount::float AS amount, e.currency, e.summary,
        COALESCE(e.updated_at, e.created_at)::text AS "updatedAt", e.raw_payload->>'TypeCode' AS "typeCode", e.raw_payload->>'DocketNumber' AS docket,
        e.raw_payload->>'proceedingUrl' AS proceeding, (e.raw_payload->>'amountOwingIndividually')::float AS individual, (e.raw_payload->>'amountOwingJointly')::float AS joint
      FROM eu_fines e WHERE e.regulator IN ('OCC', 'OSC')
        AND NOT EXISTS (SELECT 1 FROM public.regulatory_case_suppressions s WHERE s.source_row_id = e.id::text)
        AND NOT EXISTS (SELECT 1 FROM public.regulatory_case_amount_reviews r WHERE r.source_row_id = e.id::text)`)) as unknown as RuleRow[];
    const listed = new Set([...data.corrections.map((c) => c.id), ...data.suppressions.map((x) => x.sourceRowId)]);
    const plan = planSharedAmountRules(listedOnly ? [] : ruleRows.filter((row) => !listed.has(row.id)));
    console.log(JSON.stringify({ sharedAmountRules: { updates: plan.updates.length, suppressions: plan.suppressions.length } }));
    for (const u of plan.updates) {
      console.log(JSON.stringify({ rule: u.id, regulator: u.regulator, firm: u.firm, before: u.from, after: u.to }));
      if (apply) {
        const gbp = u.to === null ? null : convertToGbp(u.to, u.currency);
        const eur = u.to === null ? null : convertToEur(u.to, u.currency);
        const res = await sql.unsafe(`UPDATE eu_fines SET amount = $2, amount_gbp = $3, amount_eur = $4, summary = $5, updated_at = now() WHERE id::text = $1 AND amount::float IS NOT DISTINCT FROM $6::float`, [u.id, u.to, gbp, eur, u.summary, u.from]);
        if (res.count !== 1) { failures.push(`${u.id}: rule update matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    for (const x of plan.suppressions) {
      if (apply) {
        const res = await sql.unsafe(`INSERT INTO public.regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id) VALUES ($1, $2, $3, $4)`, [x.sourceRowId, x.regulator, x.reason, x.replacementSourceRowId]);
        if (res.count !== 1) { failures.push(`${x.sourceRowId}: rule suppression matched ${res.count} rows`); continue; }
      }
      changed++;
    }
    const ids = data.suppressions.map((x) => x.sourceRowId).concat(newSince ? [] : splitData.splits.map((x) => x.originalId));
    const gone = await sql.unsafe(`SELECT id, regulator, firm_individual, date_issued::text AS date_issued, amount_gbp::float AS amount_gbp FROM public.all_regulatory_fines_canonical WHERE id = ANY($1::text[]) ORDER BY regulator, date_issued DESC`, [ids]);
    console.log(`WILL DISAPPEAR FROM CANONICAL (new suppressions, after the view migration): ${gone.length}`);
    for (const g of gone) console.log(JSON.stringify(g));
    if (apply) await refreshViewsStandalone(["all_regulatory_fines", "all_regulatory_fines_canonical"]);
    console.log(JSON.stringify({ mode: apply ? "APPLY" : "DRY RUN", changed, failures }));
    if (failures.length) process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
