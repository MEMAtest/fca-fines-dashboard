-- Themes added after a record was first saved: from the source's own wording, or
-- from reading the official notice. A null subject means the notice was read and
-- did not state one, so it is not read again every night. To undo an addition,
-- remove the subject (and action) from the row's breach_categories.
CREATE TABLE IF NOT EXISTS public.case_subject_additions (
  source_table text NOT NULL CHECK (source_table IN ('eu_fines', 'uk_enforcement_actions', 'fca_fines')),
  source_row_id text NOT NULL,
  subject text,
  action text,
  basis text NOT NULL CHECK (basis IN ('source_wording', 'official_notice')),
  evidence_url text,
  -- Set when the site refused us or sent something other than the document.
  retry_after timestamptz,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_table, source_row_id, basis)
);
