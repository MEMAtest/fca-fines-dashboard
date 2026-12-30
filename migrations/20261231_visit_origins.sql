-- Where a visit came from: country, town, the site that linked to us, the kind of device, and a code that
-- changes every day so one person's pages can be read together. Never the network address. Idempotent.
ALTER TABLE public.fca_pageviews
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS source_host text,
  ADD COLUMN IF NOT EXISTS campaign text,
  ADD COLUMN IF NOT EXISTS device text,
  ADD COLUMN IF NOT EXISTS visitor_day text,
  ADD COLUMN IF NOT EXISTS team boolean NOT NULL DEFAULT false;

ALTER TABLE public.fca_pageviews DROP CONSTRAINT IF EXISTS fca_pageviews_visit_size_check;
ALTER TABLE public.fca_pageviews ADD CONSTRAINT fca_pageviews_visit_size_check CHECK (
  length(COALESCE(country_code, '')) <= 2
  AND length(COALESCE(city, '')) <= 60
  AND length(COALESCE(source_host, '')) <= 100
  AND length(COALESCE(campaign, '')) <= 40
  AND length(COALESCE(device, '')) <= 10
  AND length(COALESCE(visitor_day, '')) <= 16
);
