-- A signed-up reader's own country ratings. Rows are only ever added, so the
-- record shows every past decision and why. Safe to run again.

CREATE TABLE IF NOT EXISTS member_country_ratings (
  id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES export_members(id) ON DELETE CASCADE,
  country TEXT NOT NULL,
  -- NULL: the reader went back to the RegActions rating.
  level TEXT CHECK (level IN ('low', 'moderate', 'high', 'very-high', 'avoid')),
  reason TEXT NOT NULL,
  review_on DATE,
  -- What RegActions said about the country that day: score, level and official lists.
  seen JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_member_country_ratings_member ON member_country_ratings (member_id, id DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fca_app') THEN
    GRANT SELECT, INSERT, DELETE ON public.member_country_ratings TO fca_app;
    GRANT USAGE, SELECT ON SEQUENCE public.member_country_ratings_id_seq TO fca_app;
  END IF;
END
$$;
