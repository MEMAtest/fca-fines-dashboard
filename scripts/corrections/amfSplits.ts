/**
 * AMF decisions that fined several parties: one row per party, each with its own fine, read from the
 * official release (data/amfRespondentSplits.json). The combined row is suppressed, not deleted.
 *
 * The public view lets an amount stored against a notice's address replace the amount of every row
 * on that notice. Such a machine-made total must go when the notice is split, or every party shows
 * the total again (22 rows did until 29 December 2026). One set by hand is never touched.
 */
import type { Sql } from "postgres";
import { convertToGbp } from "../scraper/lib/euFineHelpers.js";
import { amfPartySummary } from "../scraper/lib/amfFines.js";

export interface AmfSplit {
  originalId: string;
  /** What the combined row holds today. A row holding anything else is left alone. */
  expectedAmount: number | null;
  decisionDate: string;
  noticeUrl: string;
  /** The opening of the official release. */
  lead: string;
  /** Set only when the split replaces an amount somebody set by hand for the whole notice. */
  replacesAmountSetByHand?: number;
  parts: Array<{ firm: string; category: "Company" | "Individual"; amount: number }>;
}

export async function applyAmfSplits(sql: Sql, splits: AmfSplit[], apply: boolean, log: (line: string) => void = console.log) {
  let changed = 0;
  const failures: string[] = [];
  for (const sp of splits) {
    const [orig] = await sql.unsafe(`SELECT amount::float AS amount FROM eu_fines WHERE id::text = $1 AND regulator = 'AMF'`, [sp.originalId]) as unknown as Array<{ amount: number | null }>;
    const done = (await sql.unsafe(`SELECT 1 FROM public.regulatory_case_suppressions WHERE source_row_id = $1`, [sp.originalId])).length > 0;
    const totals = await sql.unsafe(`SELECT amount_original::float AS amount FROM public.regulatory_amount_overrides WHERE regulator = 'AMF' AND evidence_url = public.normalise_regulatory_evidence_url($1) AND quality_status <> 'verified_override'`, [sp.noticeUrl]);
    const byHand = await sql.unsafe(`SELECT amount_original::float AS amount FROM public.regulatory_amount_overrides WHERE regulator = 'AMF' AND evidence_url = public.normalise_regulatory_evidence_url($1) AND quality_status = 'verified_override'`, [sp.noticeUrl]);
    const stored = await sql.unsafe(`SELECT (raw_payload->>'splitIndex')::int AS i, firm_individual AS firm, firm_category AS category, amount::float AS amount, summary FROM eu_fines WHERE regulator = 'AMF' AND raw_payload->>'splitFrom' = $1 ORDER BY 1`, [sp.originalId]) as unknown as Array<{ i: number; firm: string; category: string; amount: number; summary: string }>;
    const outdated = !done ? [] : sp.parts.map((part, i) => ({ part, i, was: stored.find((row) => row.i === i), summary: amfPartySummary({ name: part.firm, amount: part.amount }, sp.lead) }))
      .filter(({ part, was, summary }) => was && (was.firm !== part.firm || was.category !== part.category || Math.abs(was.amount - part.amount) > 0.005 || was.summary !== summary));
    log(JSON.stringify({ split: sp.originalId, storedAmount: orig?.amount ?? null, parts: sp.parts.map((p) => `${p.firm}=${p.amount}`), alreadySplit: done, noticeTotalToRemove: [...totals, ...byHand].map((t) => t.amount), rowsToUpdate: outdated.map(({ part, was }) => `${was!.firm}=${was!.amount} -> ${part.firm}=${part.amount}`) }));
    if (!orig) { failures.push(`${sp.originalId}: split source row missing`); continue; }
    if (done && stored.length !== sp.parts.length) { failures.push(`${sp.originalId}: ${stored.length} rows stored for ${sp.parts.length} parties`); continue; }
    if (byHand.some((row) => row.amount !== sp.replacesAmountSetByHand)) { failures.push(`${sp.originalId}: an amount set by hand for this notice would hide the split`); continue; }
    if (!done && (orig.amount === null ? sp.expectedAmount !== null : sp.expectedAmount === null || Math.abs(orig.amount - sp.expectedAmount) > 0.005)) {
      failures.push(`${sp.originalId}: stored amount ${orig.amount} is not the expected ${sp.expectedAmount}`); continue;
    }
    if (!apply) { if (!done || totals.length || byHand.length || outdated.length) changed++; continue; }
    // The parts, the suppression of the combined row and the removal of its total commit together or not at all.
    try {
      await sql.begin(async (tx) => {
        let touched = 0;
        if (!done) {
          let firstId: string | null = null;
          for (const [i, part] of sp.parts.entries()) {
            const res = await tx.unsafe(
              `INSERT INTO eu_fines (content_hash, regulator, regulator_full_name, country_code, country_name, firm_individual, firm_category, amount, currency, amount_eur, amount_gbp, date_issued, year_issued, month_issued, breach_type, breach_categories, summary, final_notice_url, source_url, raw_payload)
               SELECT encode(sha256(convert_to('split|' || o.id::text || '|' || $2::text, 'utf8')), 'hex'), o.regulator, o.regulator_full_name, o.country_code, o.country_name, $2::text, $3::text, $4::numeric, 'EUR', $4::numeric, $5::numeric, o.date_issued, o.year_issued, o.month_issued, o.breach_type, o.breach_categories,
                      $9::text, o.final_notice_url, o.source_url,
                      jsonb_build_object('splitFrom', o.id::text, 'splitIndex', $7::int, 'noticeUrl', $8::text, 'decisionDate', $6::text, 'verifiedAt', now())
                 FROM eu_fines o WHERE o.id::text = $1
               ON CONFLICT (content_hash) DO NOTHING RETURNING id::text`,
              [sp.originalId, part.firm, part.category, part.amount, convertToGbp(part.amount, "EUR"), sp.decisionDate, i, sp.noticeUrl, amfPartySummary({ name: part.firm, amount: part.amount }, sp.lead)],
            );
            if (res.length !== 1) throw new Error(`split part ${part.firm} inserted ${res.length} rows`);
            if (i === 0) firstId = (res[0] as unknown as { id: string }).id;
          }
          await tx.unsafe(
            `INSERT INTO public.regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id) VALUES ($1, 'AMF', $2, $3)`,
            [sp.originalId, "Combined row replaced by one row per party fined (see raw_payload.splitFrom).", firstId],
          );
          touched += 1;
        } else {
          // A fine changed on appeal, or a name the AMF has since removed, is corrected in the file and lands here.
          for (const { part, i, summary } of outdated) {
            const res = await tx.unsafe(`UPDATE eu_fines SET firm_individual = $3, firm_category = $4, amount = $5::numeric, amount_eur = $5::numeric, amount_gbp = $6::numeric, summary = $7, updated_at = now() WHERE regulator = 'AMF' AND raw_payload->>'splitFrom' = $1 AND (raw_payload->>'splitIndex')::int = $2`,
              [sp.originalId, i, part.firm, part.category, part.amount, convertToGbp(part.amount, "EUR"), summary]);
            if (res.count !== 1) throw new Error(`party ${part.firm} matched ${res.count} rows`);
            touched += 1;
          }
        }
        const gone = await tx.unsafe(`DELETE FROM public.regulatory_amount_overrides WHERE regulator = 'AMF' AND evidence_url = public.normalise_regulatory_evidence_url($1) AND (quality_status <> 'verified_override' OR amount_original::float = $2::float)`, [sp.noticeUrl, sp.replacesAmountSetByHand ?? null]);
        if (gone.count !== totals.length + byHand.length) throw new Error(`removed ${gone.count} notice totals, expected ${totals.length + byHand.length}`);
        if (touched + gone.count > 0) changed++;
      });
    } catch (e) {
      failures.push(`${sp.originalId}: split rolled back: ${(e as Error).message}`);
    }
  }
  return { changed, failures };
}
