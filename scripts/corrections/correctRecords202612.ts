/**
 * Corrections from the 29 and 30 December 2026 checks of notices that no longer open. Safe to run twice.
 *
 *  1. Rows held under an address the regulator has changed get the new one (`movedNotices.ts`).
 *  2. Rows that should not be shown are hidden through regulatory_case_suppressions. Nothing is deleted;
 *     removing the suppression brings the row back.
 *  3. Older FCA fines tagged Fraud only because their summary says "misleading" or "false" lose that tag. The daily
 *     FCA job reads recent years only, so the January 2027 rule change did not reach them.
 *
 *   npx tsx scripts/corrections/correctRecords202612.ts [--apply]      (through the "Corrected records" workflow)
 */
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { requireExpectedDbTarget, resolveConnectionString } from "../lib/dbTarget.js";
import { refreshAllFinesSerialised } from "../scraper/lib/refreshViews.js";
import { MOVED_NOTICES } from "../scraper/lib/movedNotices.js";
import { breachCategoriesFor, detectPrimaryBreach } from "../scraper/lib/fcaBreachKeywords.js";

const FCA_REVOKED = "The FCA revoked this ban and withdrew the notice after the conviction was overturned (FCA statement, 16 October 2026: https://www.fca.org.uk/news/statements/libor-euribor-related-bans).";

// The owner decided on 30 December 2026 that a person is not named here once the regulator has taken its notice down.
// Each was checked that day: the notice gives 404 and the regulator's own current list no longer has the person.
const TAKEN_DOWN = "The regulator has taken down its notice about this person, so the site no longer names them (checked 30 December 2026).";
const takenDown = (regulator: string, ...ids: string[]) => ids.map((id) => ({ id, regulator, reason: TAKEN_DOWN, replacement: null }));

export const HIDDEN_ROWS: ReadonlyArray<{ id: string; regulator: string; reason: string; replacement: string | null }> = [
  { id: "FCA-2021-11-01-colin-bermingham-f0b07f1b", regulator: "FCA", reason: FCA_REVOKED, replacement: null },
  { id: "FCA-2022-07-28-philippe-moryoussef-9be114dc", regulator: "FCA", reason: FCA_REVOKED, replacement: null },
  { id: "ce16e8db-b4d7-48f4-9ba3-fd2820161e15", regulator: "BDI", reason: "Second copy of Banca d'Italia provvedimento 231 of 28 July 2026, under a file name it has since changed.", replacement: "38c9f4e3-100b-4fd2-a398-b202f76eca4e" },
  { id: "72b6cf0b-1532-4036-997f-50beafd023c2", regulator: "FTDK", reason: "Second copy of the individual in the market manipulation judgment of 28 June 2021.", replacement: "961f5aac-8658-4b28-b1b8-cdca43a5c101" },
  { id: "416e1fbf-c029-427d-9a95-fc179ee0c548", regulator: "FTDK", reason: "Third copy of the individual in the market manipulation judgment of 28 June 2021.", replacement: "961f5aac-8658-4b28-b1b8-cdca43a5c101" },
  ...takenDown("CSSF", "7b6e7a00-be95-40f8-a105-da7d219a3b00"),
  ...takenDown("CNBCZ", "66a9ba7d-176b-4a06-80af-28efc9ef5b5c"),
  ...takenDown("FINMA",
    "22b8288a-e3f6-4c35-beb0-3e5dc7338286", "8298d8f8-1ae3-4234-bd5f-ea388a6609b4", "f58d4dc2-9981-4238-8bee-639b9b010f9c",
    "47722649-bc6c-4a32-a027-ec128dd41342", "4f2be5be-6633-4591-8317-7c5bd1b0c04b", "1aeed1e6-30d6-414d-b424-b9b41b788d86",
    "14572786-8433-4996-a65b-d4e81534f344"),
];

/** The new labels for an FCA fine, or null when its Fraud tag stands (or came from somewhere other than the summary). */
export function withoutWrongFraudTag(row: { summary: string | null; url: string | null; categories: string[] }) {
  const summary = row.summary ?? "";
  const rules = breachCategoriesFor(summary, row.url);
  if (!row.categories.includes("FRAUD") || rules.includes("FRAUD") || !/mislead|false/i.test(summary)) return null;
  return { breachType: detectPrimaryBreach(summary), categories: [...new Set([...rules, ...row.categories.filter((tag) => tag !== "FRAUD")])] };
}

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
        // Some notices are stored twice, and hiding the copy on show only brings the other one out.
        const copies = row.reason === TAKEN_DOWN ? await tx`
          SELECT copy.id::text AS id FROM eu_fines copy JOIN eu_fines listed ON listed.id::text = ${row.id}
          WHERE copy.regulator = listed.regulator AND copy.final_notice_url = listed.final_notice_url AND copy.id <> listed.id` : [];
        for (const id of [row.id, ...copies.map((copy) => String(copy.id))]) {
          hidden.push(`${row.regulator}: ${id}`); // the log is public, so no names
          if (!apply) continue;
          await tx`
            INSERT INTO regulatory_case_suppressions (source_row_id, regulator, reason, replacement_source_row_id)
            VALUES (${id}, ${row.regulator}, ${row.reason}, ${row.replacement}) ON CONFLICT (source_row_id) DO NOTHING`;
        }
      }
      const retagged: string[] = [];
      const tagged = await tx`
        SELECT id::text AS id, firm_individual AS party, summary, final_notice_url AS url, breach_categories AS categories
        FROM fca_fines WHERE jsonb_typeof(breach_categories) = 'array' AND breach_categories ? 'FRAUD' ORDER BY date_issued`;
      for (const row of tagged) {
        const next = withoutWrongFraudTag(row as unknown as { summary: string | null; url: string | null; categories: string[] });
        if (!next) continue;
        retagged.push(`${row.id}: ${next.categories.join(", ")}`); // the log is public, so no names
        if (apply) await tx`UPDATE fca_fines SET breach_type = ${next.breachType}, breach_categories = ${tx.json(next.categories)}, updated_at = now() WHERE id::text = ${row.id}`;
      }
      return { moved, hidden, retagged };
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
