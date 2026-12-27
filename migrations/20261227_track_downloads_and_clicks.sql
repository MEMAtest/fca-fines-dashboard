-- Record every download and every button or link press, with the page it happened on. Idempotent.
ALTER TABLE public.product_funnel_events
  ADD COLUMN IF NOT EXISTS page_path text,
  ADD COLUMN IF NOT EXISTS action_kind text,
  ADD COLUMN IF NOT EXISTS action_label text,
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS visitor_day text;

ALTER TABLE public.product_funnel_events DROP CONSTRAINT IF EXISTS product_funnel_events_event_name_check;
ALTER TABLE public.product_funnel_events ADD CONSTRAINT product_funnel_events_event_name_check CHECK (event_name IN (
  'evidence_opened', 'evidence_drawer_opened', 'official_source_opened', 'evidence_basket_added',
  'evidence_export_completed', 'fines_workspace_opened', 'regulator_workspace_opened', 'workspace_filter_changed',
  'comparison_mode_entered', 'comparison_selection_changed', 'comparison_data_opened', 'comparison_link_copied',
  'regulator_comparator_changed', 'regulator_year_changed', 'board_pack_started', 'board_pack_downloaded',
  'board_pack_advisory_opened', 'board_pack_advisory_requested', 'monitor_submitted', 'monitor_verified',
  'briefing_generated', 'file_downloaded', 'site_action'
));

ALTER TABLE public.product_funnel_events DROP CONSTRAINT IF EXISTS product_funnel_events_action_size_check;
ALTER TABLE public.product_funnel_events ADD CONSTRAINT product_funnel_events_action_size_check CHECK (
  length(COALESCE(page_path, '')) <= 160 AND length(COALESCE(action_kind, '')) <= 16
  AND length(COALESCE(action_label, '')) <= 80 AND length(COALESCE(country_code, '')) <= 2
  AND length(COALESCE(visitor_day, '')) <= 16
);
