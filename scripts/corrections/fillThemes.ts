#!/usr/bin/env npx tsx
/**
 * Give records a theme when they have none.
 *
 *   --stored        use the wording already stored for each record
 *   --notices=300   read up to 300 official notices per regulator, newest first
 *   --apply         write (default: dry run, prints what would change)
 *
 * RUN VIA .github/workflows/fill-themes.yml. Only adds: a record that already has
 * a theme is never touched, and every addition is listed in case_subject_additions.
 */
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NON_THEME_CATEGORIES } from "../../src/utils/labelConversion.js";
import { currentNoticeUrl } from "../../src/utils/sourceLinks.js";
import { requireExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { enforcementSubject, REGISTERS_WITHOUT_SUBJECT } from "../scraper/lib/enforcementSubject.js";
import { fetchBinary } from "../scraper/lib/euFineHelpers.js";
import { noticeSubject, READABLE_NOTICES } from "../scraper/lib/noticeSubject.js";
import { pdfBufferToText, politeMap } from "../scraper/lib/politePdf.js";
import { refreshViewsStandalone } from "../scraper/lib/refreshViews.js";

const TABLES = {
  eu_fines: { url: "final_notice_url", raw: "raw_payload" },
  uk_enforcement_actions: { url: "notice_url", raw: "NULL::jsonb" },
  fca_fines: { url: "final_notice_url", raw: "NULL::jsonb" },
} as const;
type Table = keyof typeof TABLES;
interface Row { id: string; regulator: string; firm: string; breach_type: string | null; summary: string | null; url: string | null; raw: unknown; categories: string[] }
interface Addition { table: Table; row: Row; subject: string | null; action: string | null; basis: "source_wording" | "official_notice"; retry?: boolean }

/** Save as we go, so a slow site or a stopped run never loses what was read. */
const CHUNK = 40;
/** This many refusals in a row means the site does not want us tonight. */
const REFUSALS = 8;
const STOP_AFTER_MS = 25 * 60 * 1000;
class NotTheDocument extends Error {}

const apply = process.argv.includes("--apply");
const useStored = process.argv.includes("--stored");
const noticeLimit = Number(process.argv.find((arg) => arg.startsWith("--notices="))?.split("=")[1] ?? 0);
if (!Number.isInteger(noticeLimit) || noticeLimit < 0 || noticeLimit > 2000) throw new Error("--notices must be between 0 and 2000");

const noTheme = `jsonb_typeof(t.breach_categories) = 'array' AND NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements_text(t.breach_categories) c(value) WHERE c.value <> ALL($1::text[]))`;
const columns = (table: Table) => `t.id::text AS id, t.regulator, t.firm_individual AS firm, t.breach_type, t.summary,
  t.${TABLES[table].url} AS url, ${TABLES[table].raw} AS raw, t.breach_categories AS categories`;

async function noticeText(regulator: string, url: string): Promise<string> {
  const options = { maxRedirects: 5, timeout: 45_000, maxContentLength: 40 * 1024 * 1024 };
  let body = await fetchBinary(currentNoticeUrl(url), options);
  if (regulator === "SEBI" && body.subarray(0, 4).toString("latin1") !== "%PDF") {
    // SEBI shows the order in a frame; follow it only to SEBI's own site.
    const file = /file=([^'"&]+\.pdf)/.exec(body.toString("utf8"))?.[1];
    const target = file ? new URL(file, "https://www.sebi.gov.in") : null;
    if (!target || target.protocol !== "https:" || target.hostname !== "www.sebi.gov.in") throw new NotTheDocument(url);
    body = await fetchBinary(target.href, options);
  }
  if (!body.subarray(0, 1024).includes("%PDF")) throw new NotTheDocument(url);
  return pdfBufferToText(body);
}

async function main() {
  requireExpectedDbTarget("fill themes");
  const connection = resolveConnectionString()!.trim();
  const sql = postgres(connection, { max: 1, ssl: connection.includes("sslmode=") ? { rejectUnauthorized: false } : false, connection: apply ? {} : { default_transaction_read_only: true } as never });
  let changed = 0;
  const nonThemes = [...NON_THEME_CATEGORIES];
  const counts: Record<string, number> = {};

  async function save(additions: Addition[]) {
    for (const { row, subject, basis } of additions) if (subject) {
      const key = `${basis} ${row.regulator} ${subject}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    if (!apply) return;
    for (let at = 0; at < additions.length; at += 500) {
      const batch = additions.slice(at, at + 500);
      await sql.begin(async (transaction) => {
        const tx = transaction as unknown as postgres.Sql;
        const written = new Set<string>();
        for (const table of Object.keys(TABLES) as Table[]) {
          const rows = batch.filter((item) => item.table === table);
          if (!rows.length) continue;
          const next = rows.map(({ row, subject, action }) => JSON.stringify(subject || action
            ? [...new Set([...row.categories.filter((value) => value !== "OTHER"), ...(action ? [action] : []), ...(subject ? [subject] : [])])]
            : row.categories));
          // Compare-and-set: a row changed since it was read is left alone.
          const done = await tx.unsafe(`UPDATE ${table} t SET breach_categories = v.next::jsonb, updated_at = now()
            FROM unnest($1::text[], $2::text[], $3::text[]) AS v(id, was, next)
            WHERE t.id::text = v.id AND t.breach_categories = v.was::jsonb AND v.was::jsonb <> v.next::jsonb RETURNING t.id::text AS id`,
          [rows.map((item) => item.row.id), rows.map((item) => JSON.stringify(item.row.categories)), next]);
          changed += done.length;
          for (const row of done) written.add(`${table} ${String(row.id)}`);
        }
        // Only what was really written, or read and found to say nothing.
        const listed = batch.filter((item) => !item.subject || written.has(`${item.table} ${item.row.id}`));
        if (listed.length) await tx`INSERT INTO case_subject_additions ${tx(listed.map((item) => ({
          source_table: item.table, source_row_id: item.row.id, subject: item.subject, action: item.action,
          basis: item.basis, evidence_url: item.row.url,
          retry_after: item.retry ? new Date(Date.now() + 30 * 86_400_000) : null,
        })))} ON CONFLICT (source_table, source_row_id, basis) DO UPDATE SET subject = EXCLUDED.subject, action = EXCLUDED.action, evidence_url = EXCLUDED.evidence_url, retry_after = EXCLUDED.retry_after, added_at = now()`;
      });
    }
  }

  try {
    if (apply) await sql.unsafe(readFileSync(fileURLToPath(new URL("../../migrations/20261228_case_subject_additions.sql", import.meta.url)), "utf8"));
    if (useStored) for (const table of Object.keys(TABLES) as Table[]) {
      const rows = (await sql.unsafe(`SELECT ${columns(table)} FROM ${table} t WHERE ${noTheme} AND t.regulator <> ALL($2::text[])`,
        [nonThemes, [...REGISTERS_WITHOUT_SUBJECT]])) as unknown as Row[];
      await save(rows.flatMap((row) => {
        const subject = enforcementSubject({ regulator: row.regulator, firm: row.firm ?? "", breachType: row.breach_type, summary: row.summary, raw: row.raw });
        return subject ? [{ table, row, subject, action: null, basis: "source_wording" as const }] : [];
      }));
    }
    if (noticeLimit) {
      const [{ ready }] = await sql<Array<{ ready: boolean }>>`SELECT to_regclass('public.case_subject_additions') IS NOT NULL AS ready`;
      // Each regulator is its own site, so read them side by side but gently within each.
      const stopAt = Date.now() + STOP_AFTER_MS;
      await Promise.all(READABLE_NOTICES.map(async (regulator) => {
        const wanted: Array<{ table: Table; row: Row }> = [];
        for (const table of Object.keys(TABLES) as Table[]) {
          const rows = (await sql.unsafe(`SELECT ${columns(table)} FROM ${table} t WHERE ${noTheme} AND t.regulator = $2 AND t.${TABLES[table].url} LIKE 'https://%'
            ${ready ? `AND NOT EXISTS (SELECT 1 FROM case_subject_additions a WHERE a.source_table = '${table}' AND a.source_row_id = t.id::text AND a.basis = 'official_notice' AND (a.retry_after IS NULL OR a.retry_after > now()))` : ""}
            ORDER BY t.date_issued DESC, t.id LIMIT $3`, [nonThemes, regulator, noticeLimit])) as unknown as Row[];
          wanted.push(...rows.map((row) => ({ table, row })));
        }
        const tally = { regulator, wanted: wanted.length, read: 0, withSubject: 0, refused: 0, failed: 0 };
        let refusedInRow = 0;
        for (let at = 0; at < wanted.length && refusedInRow < REFUSALS && Date.now() < stopAt; at += CHUNK) {
          const found = await politeMap(wanted.slice(at, at + CHUNK), async ({ table, row }): Promise<Addition | null> => {
            if (refusedInRow >= REFUSALS || Date.now() > stopAt) return null;
            const nothing = { table, row, subject: null, action: null, basis: "official_notice" as const };
            try {
              const reading = noticeSubject(regulator, row.firm ?? "", await noticeText(regulator, row.url!));
              refusedInRow = 0;
              tally.read += 1;
              if (reading.subject) tally.withSubject += 1;
              return { ...nothing, ...reading };
            } catch (error) {
              const status = (error as { response?: { status?: number } }).response?.status;
              if (status === 404 || status === 410) return nothing;
              if (status === 403) refusedInRow += 1;
              if (status === 403 || error instanceof NotTheDocument) {
                tally.refused += 1;
                return { ...nothing, retry: true };
              }
              tally.failed += 1;
              return null;
            }
          }, { concurrency: 2, delayMs: 500 });
          // Once a site is refusing us, its last answers say nothing about the documents.
          await save(found.filter((item): item is Addition => item !== null && !(item.retry && refusedInRow >= REFUSALS)));
        }
        console.log(JSON.stringify(tally));
      }));
    }
    console.log(JSON.stringify({ mode: apply ? "APPLY" : "DRY RUN", changed, counts }, null, 1));
  } finally {
    await sql.end();
  }
  if (apply && changed) await refreshViewsStandalone(["public.all_regulatory_fines", "public.all_regulatory_fines_canonical"]);
}

main().catch((error) => { console.error(error); process.exit(1); });
