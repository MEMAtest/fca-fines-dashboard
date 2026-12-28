/**
 * Brings stored OCC and OSC rows into line with lib/sharedAmounts.ts, and hides OSC snapshots
 * that an earlier balance left behind. Pure: the corrections script applies the plan.
 */
import { occShare, oscShares, withNote, type Share } from "../scraper/lib/sharedAmounts.js";

export interface RuleRow {
  id: string;
  regulator: "OCC" | "OSC";
  firm: string;
  /** OCC only: the bank on the register line, which is not always the party. */
  institution?: string | null;
  amount: number | null;
  currency: string;
  summary: string;
  updatedAt: string;
  typeCode: string | null;
  docket: string | null;
  proceeding: string | null;
  individual: number | null;
  joint: number | null;
}

export interface RulePlan {
  updates: Array<{ id: string; regulator: string; firm: string; from: number | null; to: number | null; currency: string; summary: string }>;
  suppressions: Array<{ sourceRowId: string; regulator: string; replacementSourceRowId: string; reason: string }>;
}

const firmKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function planSharedAmountRules(rows: RuleRow[]): RulePlan {
  const plan: RulePlan = { updates: [], suppressions: [] };
  const change = (row: RuleRow, share: Share) => {
    const summary = withNote(row.summary, share.note);
    if (row.amount === share.amount && summary === row.summary) return;
    plan.updates.push({ id: row.id, regulator: row.regulator, firm: row.firm, from: row.amount, to: share.amount, currency: row.currency, summary });
  };

  for (const row of rows.filter((item) => item.regulator === "OCC")) {
    const share = occShare({ typeCode: row.typeCode, docket: row.docket, institution: row.institution || row.firm, amount: row.amount });
    // A restitution row already cleared keeps its note.
    if (row.typeCode === "REST" && row.amount === null) continue;
    if (share.note || share.amount !== row.amount) change(row, share);
  }

  // OSC: the unpaid list holds one balance per respondent and proceeding. Every other stored row
  // for that pair is an earlier balance or a second import of the same one.
  const groups = new Map<string, RuleRow[]>();
  for (const row of rows.filter((item) => item.regulator === "OSC" && item.proceeding)) {
    const key = `${firmKey(row.firm)}|${row.proceeding}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const current: Array<RuleRow & { proceeding: string }> = [];
  for (const group of groups.values()) {
    const [keep, ...older] = [...group].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
    current.push(keep as RuleRow & { proceeding: string });
    for (const row of older) {
      plan.suppressions.push({
        sourceRowId: row.id, regulator: "OSC", replacementSourceRowId: keep!.id,
        reason: "Earlier snapshot of the same OSC unpaid-sanctions entry (same respondent and proceeding); the latest stored balance is kept.",
      });
    }
  }
  for (const [row, share] of oscShares(current)) change(row, share);
  return plan;
}
