-- Whose network a visit came from, when that is a firm or public body, and the saved visitor report RUNway reads.
-- The address is used for the look-up and never stored. Idempotent.
ALTER TABLE public.fca_pageviews
  ADD COLUMN IF NOT EXISTS network text,
  ADD COLUMN IF NOT EXISTS network_kind text;

ALTER TABLE public.fca_pageviews DROP CONSTRAINT IF EXISTS fca_pageviews_network_check;
ALTER TABLE public.fca_pageviews ADD CONSTRAINT fca_pageviews_network_check CHECK (
  length(COALESCE(network, '')) <= 80 AND COALESCE(network_kind, 'firm') IN ('firm', 'company', 'hosting')
);

-- Built by scripts/load-networks.ts. Holds firms, companies and data centres only: a home or mobile connection is not in it.
CREATE TABLE IF NOT EXISTS public.visit_networks (
  first inet PRIMARY KEY,
  last inet NOT NULL,
  kind text NOT NULL CHECK (kind IN ('firm', 'company', 'hosting')),
  name text CHECK (length(name) <= 80)
);

CREATE TABLE IF NOT EXISTS public.visitor_reports (
  name text PRIMARY KEY,
  made_at timestamptz NOT NULL DEFAULT now(),
  report jsonb NOT NULL
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fca_app') THEN
    GRANT SELECT ON public.visit_networks TO fca_app;
    GRANT SELECT, INSERT, UPDATE ON public.visitor_reports TO fca_app;
  END IF;
END
$$;
