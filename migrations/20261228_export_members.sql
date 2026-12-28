-- The free sign-up in front of every data export. Safe to run again.

CREATE TABLE IF NOT EXISTS export_members (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  organisation TEXT NOT NULL,
  weekly_digest BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_export_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_export_members_created ON export_members (created_at DESC);

-- A pending sign-up. Only a keyed hash of the code is kept; rows go after a day.
CREATE TABLE IF NOT EXISTS export_sign_in_codes (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  name TEXT,
  organisation TEXT,
  weekly_digest BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_export_codes_email ON export_sign_in_codes (email, id DESC);
CREATE INDEX IF NOT EXISTS idx_export_codes_created ON export_sign_in_codes (created_at);

-- Codes sent and wrong guesses per hour, by keyed hash of the email and network address.
CREATE TABLE IF NOT EXISTS export_code_rate (
  bucket TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);

CREATE TABLE IF NOT EXISTS export_log (
  id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES export_members(id) ON DELETE CASCADE,
  what TEXT NOT NULL,
  format TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  page_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_export_log_created ON export_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_export_log_member ON export_log (member_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fca_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_members TO fca_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_sign_in_codes TO fca_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_code_rate TO fca_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_log TO fca_app;
    GRANT USAGE, SELECT ON SEQUENCE public.export_members_id_seq TO fca_app;
    GRANT USAGE, SELECT ON SEQUENCE public.export_sign_in_codes_id_seq TO fca_app;
    GRANT USAGE, SELECT ON SEQUENCE public.export_log_id_seq TO fca_app;
  END IF;
END
$$;
