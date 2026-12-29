/**
 * Two corrections from the 29 December 2026 check of notices that no longer open. Safe to run twice.
 *
 *  1. Rows held under an address the regulator has changed get the new one (`movedNotices.ts`).
 *  2. Rows that should not be shown are hidden through regulatory_case_suppressions. Nothing is deleted;
 *     removing the suppression brings the row back.
 *
 *   npx tsx scripts/corrections/correctRecords202612.ts [--apply]      (through the "Corrected records" workflow)
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { requireExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";
import { MOVED_NOTICES } from "../scraper/lib/movedNotices.js";

const FCA_REVOKED = "The FCA revoked this ban and withdrew the notice after the conviction was overturned (FCA statement, 16 October 2026: https://www.fca.org.uk/news/statements/libor-euribor-related-bans).";

export const HIDDEN_ROWS = [
  { id: "FCA-2021-11-01-colin-bermingham-f0b07f1b", regulator: "FCA", reason: FCA_REVOKED, replacement: null },
  { id: "FCA-2022-07-28-philippe-moryoussef-9be114dc", regulator: "FCA", reason: FCA_REVOKED, replacement: null },
  { id: "ce16e8db-b4d7-48f4-9ba3-fd2820161e15", regulator: "BDI", reason: "Second copy of Banca d'Italia provvedimento 231 of 28 July 2026, under a file name it has since changed.", replacement: "38c9f4e3-100b-4fd2-a398-b202f76eca4e" },
  { id: "72b6cf0b-1532-4036-997f-50beafd023c2", regulator: "FTDK", reason: "Second copy of the individual in the market manipulation judgment of 28 June 2021.", replacement: "961f5aac-8658-4b28-b1b8-cdca43a5c101" },
  { id: "416e1fbf-c029-427d-9a95-fc179ee0c548", regulator: "FTDK", reason: "Third copy of the individual in the market manipulation judgment of 28 June 2021.", replacement: "961f5aac-8658-4b28-b1b8-cdca43a5c101" },
] as const;

async function main() {
  const apply = process.argv.includes("--apply");
  requireExpectedDbTarget("correctRecords202612");
  const url = resolveConnectionString();
  if (!url) throw new Error("DATABASE_URL is required");
  const sql = postgres(url, { max: 1, ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined });
  try {
    const report = await sql.begin(async (transaction) => {
      const tx = transaction as unknown as typeof sql;
      const moved: string[] = [];
      for (const [from, to] of Object.entries(MOVED_NOTICES)) {
        const rows = await tx`SELECT id::text AS id, firm_individual AS party FROM eu_fines WHERE final_notice_url = ${from} OR source_url = ${from}`;
        moved.push(...rows.map((row) => `${row.party}: ${to}`));
        if (apply) {
          await tx`
            UPDATE eu_fines SET updated_at = now(),
              final_notice_url = CASE WHEN final_notice_url = ${from} THEN ${to} ELSE final_notice_url END,
              source_url = CASE WHEN source_url = ${from} THEN ${to} ELSE source_url END
            WHERE final_notice_url = ${from} OR source_url = ${from}`;
        }
      }
      const hidden: string[] = [];
      for (const row of HIDDEN_ROWS) {
        const [found] = await tx`
          SELECT firm_individual AS party FROM uk_enforcement_actions WHERE id::text = ${row.id}
          UNION ALL SELECT firm_individual FROM eu_fines WHERE id::text = ${row.id}`;
        const [kept] = row.replacement ? await tx`SELECT 1 FROM eu_fines WHERE id::text = ${row.replacement}` : [true];
        if (!found || !kept) throw new Error(`Expected ${row.id} and the row that replaces it; found=${Boolean(found)} kept=${Boolean(kept)}`);
        hidden.push(`${row.regulator}: ${found.party}`);
        if (apply) {
          await tx`
            INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
            VALUES (${row.id}, ${row.regulator}, ${row.reason}, ${row.replacement}) ON CONFLICT (source_row_id) DO NOTHING`;
        }
      }
      return { moved, hidden };
    });
    if (apply) await refreshAllFinesSerialised(sql);
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", ...report }, null, 1));
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => { console.error("correctRecords202612 failed:", error); process.exit(1); });
}
