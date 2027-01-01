import type { Sql } from "postgres";

/**
 * Gives every FCA case its permanent page id. Until January 2027 this only happened when somebody ran
 * the data-trust migration by hand, so cases added after October 2026 (Equifax among them) had no page.
 * Safe to repeat: a case that has an id keeps it.
 */
export async function registerFcaCases(sql: Sql<any>): Promise<number> {
  const added = await sql`
    INSERT INTO public.regulatory_case_registry (source_row_id, current_fingerprint)
    SELECT canonical.id::text, canonical.canonical_case_id
    FROM public.all_regulatory_fines_canonical AS canonical
    WHERE canonical.regulator = 'FCA'
      AND NOT EXISTS (SELECT 1 FROM public.regulatory_case_registry known WHERE known.source_row_id = canonical.id::text)
      AND NOT EXISTS (SELECT 1 FROM public.regulatory_case_registry known WHERE known.current_fingerprint = canonical.canonical_case_id)
      AND NOT EXISTS (SELECT 1 FROM public.regulatory_case_aliases alias WHERE alias.fingerprint = canonical.canonical_case_id)
    ON CONFLICT DO NOTHING
    RETURNING current_fingerprint, public_case_id
  `;
  for (const row of added) {
    await sql`
      INSERT INTO public.regulatory_case_aliases (fingerprint, public_case_id)
      VALUES (${row.current_fingerprint}, ${row.public_case_id})
      ON CONFLICT (fingerprint) DO NOTHING
    `;
  }
  return added.length;
}
