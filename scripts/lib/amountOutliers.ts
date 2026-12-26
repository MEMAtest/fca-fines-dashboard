/**
 * Amount outlier rules over canonical enforcement rows. Pure functions; used by
 * scripts/monitoring/checkAmountOutliers.ts (monitor + quarantine) and tests.
 *
 * A candidate is NOT automatically wrong: it needs a human or source check.
 * Source-bound maximum checks require a matching human review; legacy decisions
 * are recorded in scripts/monitoring/data/reviewedAmountOutliers.json.
 * Until then the monitor fails closed (quarantines the row from public amounts).
 */
import { maximumReview } from "./amountOutlierEvidence.js";

export interface OutlierRow {
  id: string;
  regulator: string;
  firm_individual: string;
  date_issued: string;
  amount_original: number | null;
  currency: string | null;
  amount_gbp: number | null;
  summary: string | null;
  breach_type: string | null;
  amount_quality?: string | null;
  requires_amount_review?: boolean | null;
  notice_url?: string | null;
  review_status?: string | null;
  review_attributed?: boolean | null;
  review_evidence_url?: string | null;
}

export type OutlierRule = "over-1bn" | "10x-regulator-max" | "10x-text-figure" | "fca-decision-notice" | "review-evidence-drift";
export interface OutlierCandidate { row: OutlierRow; rule: OutlierRule; detail: string }

export const OUTLIER_MIN_GBP = 5_000_000;
const SYMBOL = "(?:£|€|\\$|US\\$|EUR|GBP|USD|AUD|CAD|CHF)";
const SCALE = "(billion|bn|million|mn|m\\b|thousand|k\\b)?";

/** Currency-marked figures quoted in text, as plain numbers (no dates, years or bare numerals). */
export function markedFigures(rawText: string): number[] {
  // Stored summaries keep HTML entities (e.g. &#x20AC;15,810); decode the currency symbols first.
  const text = rawText.replace(/&#x20AC;|&#8364;|&euro;/gi, "€").replace(/&#xA3;|&#163;|&pound;/gi, "£");
  const out: number[] = [];
  const mult = (s?: string) => {
    const v = (s ?? "").toLowerCase();
    return /^(billion|bn)$/.test(v) ? 1e9 : /^(million|mn|m)$/.test(v) ? 1e6 : /^(thousand|k)$/.test(v) ? 1e3 : 1;
  };
  const num = (raw: string) => {
    const r = raw.replace(/\s/g, "");
    if (/^\d{1,3}([.,]\d{3})+$/.test(r)) return Number(r.replace(/[.,]/g, ""));
    return Number(r.replace(",", "."));
  };
  for (const m of text.matchAll(new RegExp(`${SYMBOL}\\s*(\\d[\\d.,\\s]*\\d|\\d)\\s*${SCALE}`, "gi"))) {
    const v = num(m[1]) * mult(m[2]);
    if (Number.isFinite(v) && v > 0) out.push(v);
  }
  for (const m of text.matchAll(/(\d[\d.,]*\d|\d)\s*(million|miljoen|mln|euro|euros|pounds|dollars)\b/gi)) {
    const unit = m[2].toLowerCase();
    const v = num(m[1]) * (/^(million|miljoen|mln)$/.test(unit) ? 1e6 : 1);
    if (Number.isFinite(v) && v > 0) out.push(v);
  }
  return out;
}

export function findAmountOutliers(rows: OutlierRow[], reviewedIds: ReadonlySet<string> = new Set()): OutlierCandidate[] {
  const out: OutlierCandidate[] = [];
  const sorted = [...rows].sort((a, b) => a.date_issued.localeCompare(b.date_issued) || a.id.localeCompare(b.id));
  const prevMax = new Map<string, number>();
  for (const r of sorted) {
    const gbp = Number(r.amount_gbp ?? 0);
    const before = out.length;
    const verified = r.amount_quality === "verified_override";
    const review = maximumReview(r);
    if (review === "drift") {
      // Do not overwrite an approval or let a changed value raise the baseline.
      out.push({ row: r, rule: "review-evidence-drift", detail: "Approved review does not match the recorded party, notice, date, amount, conversion or review attribution" });
      continue;
    }
    const skip = (review === "untracked" && reviewedIds.has(r.id)) || verified || r.requires_amount_review === true;
    let flagged = false;
    if (!skip && gbp > 0) {
      // A proposed (Decision Notice) or hardship-waived FCA figure must never reach rankings.
      if (r.regulator === "FCA" && (/\/decision-notices\//i.test(r.notice_url ?? "") || /would have imposed|serious financial hardship/i.test(r.summary ?? ""))) {
        out.push({ row: r, rule: "fca-decision-notice", detail: `Decision Notice / hardship figure GBP ${gbp.toLocaleString("en-GB")}` });
      }
      if (gbp >= 1e9) out.push({ row: r, rule: "over-1bn", detail: `GBP ${gbp.toLocaleString("en-GB")}` });
      const pm = prevMax.get(r.regulator);
      if (review !== "approved" && pm && gbp >= OUTLIER_MIN_GBP && gbp >= 10 * pm) {
        out.push({ row: r, rule: "10x-regulator-max", detail: `GBP ${gbp.toLocaleString("en-GB")} vs previous ${r.regulator} max ${pm.toLocaleString("en-GB")}` });
      }
      const orig = Number(r.amount_original ?? 0);
      if (orig >= 1_000_000) {
        const figs = markedFigures(`${r.breach_type ?? ""} ${r.summary ?? ""}`).filter((f) => f >= 100);
        // Either every quoted figure is 10x+ smaller than the stored amount, or the stored amount is
        // exactly a power-of-ten multiple of a quoted figure (a scale/decimal parse error), even
        // when a corrupt headline in the same text repeats the stored value.
        const scaled = r.regulator === "DNB" && figs.some((f) => [10, 100, 1000, 1_000_000].some((k) => Math.abs(orig / f - k) / k < 0.005));
        if (figs.length && ((!figs.some((f) => Math.abs(f - orig) / orig < 0.02) && figs.every((f) => orig >= 10 * f)) || scaled)) {
          out.push({ row: r, rule: "10x-text-figure", detail: `stored ${orig.toLocaleString("en-GB")} vs text figures ${[...new Set(figs)].slice(0, 4).join(", ")}` });
        }
      }
    }
    // The baseline is built only from amounts that are not themselves suspect (flagged and
    // unreviewed rows never raise it), so one wrong value cannot make the next one look normal.
    flagged = out.length > before;
    if (gbp > 0 && !flagged && !r.requires_amount_review) prevMax.set(r.regulator, Math.max(prevMax.get(r.regulator) ?? 0, gbp));
  }
  return out;
}
