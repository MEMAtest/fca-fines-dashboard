-- A signed-up reader's country checklists, so they open on any device. Safe to run again.

CREATE TABLE IF NOT EXISTS member_checklists (
  member_id BIGINT NOT NULL REFERENCES export_members(id) ON DELETE CASCADE,
  country TEXT NOT NULL,
  work JSONB NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (member_id, country)
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fca_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_checklists TO fca_app;
  END IF;
END
$$;
