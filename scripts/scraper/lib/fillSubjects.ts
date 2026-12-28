import type { Sql } from "postgres";
import { isThemeCategory } from "../../../src/utils/labelConversion.js";
import { NOTICE_ACTION } from "./noticeSubject.js";
import { withSubject, type SubjectInput } from "./enforcementSubject.js";

const KEY_COLUMNS = {
  eu_fines: "content_hash",
  uk_enforcement_actions: "source_identity_key",
  fca_fines: "content_hash",
} as const;

/**
 * Give each incoming row a subject before it is saved.
 *
 * The subject comes from the source's own words when they state one. Failing
 * that, a subject already stored for the row is kept: it may have been read
 * from the notice itself, which the register page does not repeat, and a plain
 * overwrite would blank it every night. A row whose notice was read this time
 * already holds the answer, so it is left as it is.
 */
export async function fillSubjects<T extends { breachCategories: string[]; subjectFromNotice?: boolean }>(
  sql: Sql,
  table: keyof typeof KEY_COLUMNS,
  rows: T[],
  keyOf: (row: T) => string,
  inputOf: (row: T) => SubjectInput,
): Promise<void> {
  const open = rows.filter((row) => !row.subjectFromNotice);
  for (const row of open) row.breachCategories = withSubject(row.breachCategories, inputOf(row));
  const blank = open.filter((row) => !row.breachCategories.some(isThemeCategory));
  if (!blank.length) return;
  const stored = (await sql.unsafe(
    `SELECT ${KEY_COLUMNS[table]} AS key, breach_categories AS categories FROM ${table} WHERE ${KEY_COLUMNS[table]} = ANY($1) AND jsonb_typeof(breach_categories) = 'array'`,
    [[...new Set(blank.map(keyOf))]],
  )) as unknown as Array<{ key: string; categories: string[] }>;
  const byKey = new Map(stored.map((row) => [row.key, row.categories]));
  for (const row of blank) {
    const before = byKey.get(keyOf(row)) ?? [];
    if (!before.some(isThemeCategory)) continue;
    const kept = before.filter((value) => isThemeCategory(value) || value === NOTICE_ACTION);
    row.breachCategories = [...new Set([...row.breachCategories.filter((value) => value !== "OTHER"), ...kept])];
  }
}
