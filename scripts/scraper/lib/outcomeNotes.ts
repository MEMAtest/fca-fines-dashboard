import type { Sql } from "postgres";
import data from "../../corrections/data/readOutcomes.json" with { type: "json" };
import { loadVerifiedFile } from "./protectVerifiedAmounts.js";
import { withoutOutcome } from "./finraOutcomeSync.js";

/** How a case with no fine ended, read by a person from the regulator's own page (data/readOutcomes.json). */
export interface OutcomeNote { id: string; regulator: string; party: string; note: string }
export const outcomeNotes = data.notes as OutcomeNote[];

/** "Investigation opened" stops being true once the regulator lists the case as past. */
const outOfDate = (note: string, summary: string) => /\binvestigation opened\b/.test(note) && /- Past$/.test(withoutOutcome(summary));

export function planNotes(notes: OutcomeNote[], rows: Array<{ id: string; summary: string }>) {
  const stored = new Map(rows.map((row) => [row.id, row.summary]));
  const missing = notes.filter(({ id }) => !stored.has(id));
  const changes = notes.filter(({ id, note }) => stored.has(id) && !outOfDate(note, stored.get(id)!))
    .map(({ id, note }) => ({ id, was: stored.get(id)!, summary: `${withoutOutcome(stored.get(id)!)} ${note}`.trim() }))
    .filter(({ was, summary }) => was !== summary);
  return { changes, missing };
}

const TABLES = [["eu_fines", "amount"], ["uk_enforcement_actions", "amount_original"]] as const;

/**
 * Every collection ends by refreshing the public view, whichever way it writes, so this runs there. A collection
 * rewrites a name or summary whenever the regulator's page, or our reading of it, changes. This puts back what a
 * person recorded: the outcome of a case with no fine, and a name corrected by hand. A case that has a fine by now
 * keeps its new text, and a name changes only from the exact wrong reading that was corrected.
 */
export async function restoreRecorded(sql: Sql<any>): Promise<{ outcomes: number; names: number }> {
  const done = { outcomes: 0, names: 0 };
  const corrected = loadVerifiedFile().nameCorrections ?? [];
  for (const [table, amount] of TABLES) {
    const rows = (await sql.unsafe(
      `SELECT id::text AS id, coalesce(summary, '') AS summary FROM ${table} WHERE id::text = ANY($1) AND coalesce(${amount}, 0) = 0`,
      [outcomeNotes.map(({ id }) => id)],
    )) as unknown as Array<{ id: string; summary: string }>;
    const { changes } = planNotes(outcomeNotes, [...rows]);
    if (changes.length > 0) {
      const written = await sql.unsafe(
        `UPDATE ${table} t SET summary = c.summary, updated_at = now()
           FROM unnest($1::text[], $2::text[], $3::text[]) AS c(id, was, summary)
          WHERE t.id::text = c.id AND coalesce(t.summary, '') = c.was`,
        [changes.map((c) => c.id), changes.map((c) => c.was), changes.map((c) => c.summary)],
      );
      done.outcomes += written.count;
    }
    const names = corrected.filter((entry) => entry.table === table && entry.expectedName && entry.newName);
    if (names.length > 0) {
      const written = await sql.unsafe(
        `UPDATE ${table} t SET firm_individual = c.name, updated_at = now()
           FROM unnest($1::text[], $2::text[], $3::text[]) AS c(id, was, name)
          WHERE t.id::text = c.id AND t.firm_individual = c.was`,
        [names.map((n) => n.id), names.map((n) => n.expectedName!), names.map((n) => n.newName!)],
      );
      done.names += written.count;
      // Pages show the headline, not the name, while the type still says nobody is named.
      const named = names.filter((entry) => !/^unnamed/i.test(entry.newName!));
      await sql.unsafe(
        `UPDATE ${table} t SET firm_category = c.category, updated_at = now()
           FROM unnest($1::text[], $2::text[], $3::text[]) AS c(id, name, category)
          WHERE t.id::text = c.id AND t.firm_individual = c.name AND t.firm_category = 'Unnamed party'`,
        [named.map((n) => n.id), named.map((n) => n.newName!), named.map((n) => n.category ?? "Firm or Individual")],
      );
    }
  }
  if (done.outcomes + done.names > 0) console.log(`📝 Put back ${done.outcomes} recorded outcome(s) and ${done.names} corrected name(s)`);
  return done;
}
