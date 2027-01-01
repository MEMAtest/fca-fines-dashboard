-- Run within one transaction. Rehearse with rollback before committing.
-- Preserve the current public ID for the winning row. Distinguish another
-- SPK offence only when both its register entry and the conduct differ.
-- No source tables are rewritten. The old projection stays available for rollback.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '180s';
DO $migration$
DECLARE
  target regclass := 'public.all_regulatory_fines_canonical'::regclass;
  trusted regclass := 'public.all_regulatory_fines_trusted'::regclass;
  original text := pg_get_viewdef(target, true);
  reader text := pg_get_viewdef(trusted, true);
  candidate text;
  anchor text := $a$WHEN upper(fines.regulator) = 'BCB'$a$;
  branch text := $b$WHEN fines.regulator = 'SPK' AND fines.source_url = 'https://idariyaptirimlar.spk.gov.tr/IdariParaCezalari'
                      AND (fines.breach_type, fines.summary) IS DISTINCT FROM
                          (first_value(fines.breach_type) OVER spk, first_value(fines.summary) OVER spk)
                    THEN md5(concat_ws('|', fines.breach_type, fines.summary))
                    $b$;
  win text := $w$WINDOW spk AS (PARTITION BY fines.regulator, fines.source_url, fines.firm_individual, fines.date_issued,
               fines.amount_original, fines.currency ORDER BY fines.created_at DESC NULLS LAST, fines.id DESC)
        $w$;
  ix record;
  before_count integer;
  after_count integer;
  rebuilt integer := 0;
  expected text[] := ARRAY['48e18996-7c3f-4aaf-a5ac-b806eb6ec47f','f3b330d7-9077-4950-9013-2b4bee040ddf'];
  original_comment text := obj_description(target, 'pg_class');
BEGIN
  IF NOT pg_try_advisory_xact_lock(72140331) THEN RAISE EXCEPTION 'A collection is refreshing'; END IF;
  IF current_user <> 'fca_app' OR md5(original) <> '7b536836011c3aa8612a9db141449bb9'
    OR md5(reader) <> '8fb3d5ddc982debb6643ea24e4618a69'
    OR to_regclass('public.canonical_before_spk_20270101') IS NOT NULL
    OR EXISTS (SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid=d.objid
      WHERE d.refobjid=target AND r.ev_class NOT IN (target,trusted)) THEN
    RAISE EXCEPTION 'Unexpected database, projection, dependencies or prior migration';
  END IF;
  candidate := replace(replace(original,anchor,branch || anchor),'), identified AS (',win || '), identified AS (');
  SELECT count(*) INTO before_count FROM public.all_regulatory_fines_canonical;
  EXECUTE 'CREATE MATERIALIZED VIEW public.spk_candidate_20270101 AS ' || candidate;
  SELECT count(*) INTO after_count FROM public.spk_candidate_20270101;
  FOR ix IN SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public'
     AND tablename='all_regulatory_fines_canonical' ORDER BY indexname LOOP
    rebuilt := rebuilt+1;
    EXECUTE replace(replace(ix.indexdef,' ON public.all_regulatory_fines_canonical ',
        ' ON public.spk_candidate_20270101 '),'INDEX ' || ix.indexname || ' ','INDEX spk_20270101_' || rebuilt || ' ');
  END LOOP;
  IF rebuilt <> 13 THEN RAISE EXCEPTION 'Index set changed'; END IF;
  GRANT SELECT ON public.spk_candidate_20270101 TO monitor_readonly;
  EXECUTE format('COMMENT ON MATERIALIZED VIEW public.spk_candidate_20270101 IS %L',original_comment);
  ANALYZE public.spk_candidate_20270101;
  -- Without statistics and indexes, an anti-match against a fresh projection
  -- can repeatedly scan every row. Compare the two complete sets with one join.
  RAISE NOTICE 'Indexes ready';
  SET LOCAL enable_nestloop = off;
  SET LOCAL work_mem = '32MB';
  IF after_count <> before_count + 2
    OR (SELECT count(DISTINCT id) FROM public.spk_candidate_20270101) <> after_count
    OR (SELECT count(DISTINCT canonical_case_id) FROM public.spk_candidate_20270101) <> after_count
    OR (SELECT count(*) FROM public.spk_candidate_20270101 WHERE id = ANY(expected)
      AND regulator='SPK' AND amount_original=246511.47 AND currency='TRY') <> 2
    OR EXISTS (SELECT 1 FROM public.all_regulatory_fines_canonical WHERE id = ANY(expected))
    OR EXISTS (
      SELECT 1 FROM public.all_regulatory_fines_canonical o
      LEFT JOIN public.spk_candidate_20270101 n USING (id)
      WHERE n.id IS NULL OR (to_jsonb(o) - 'duplicate_count') IS DISTINCT FROM (to_jsonb(n) - 'duplicate_count')
        OR (o.duplicate_count IS DISTINCT FROM n.duplicate_count AND
          NOT (o.regulator='SPK' AND o.duplicate_count=2 AND n.duplicate_count=1))
    ) THEN RAISE EXCEPTION 'Candidate differs beyond the two expected SPK entries'; END IF;
  SET LOCAL enable_nestloop = on;
  RAISE NOTICE 'Verified projection';
  IF (SELECT relacl FROM pg_class WHERE oid=target) IS DISTINCT FROM
     (SELECT relacl FROM pg_class WHERE oid='public.spk_candidate_20270101'::regclass)
    THEN RAISE EXCEPTION 'Projection permissions differ'; END IF;
  -- Only the following short metadata switch needs the reader lock.
  ALTER MATERIALIZED VIEW public.all_regulatory_fines_canonical RENAME TO canonical_before_spk_20270101;
  ALTER MATERIALIZED VIEW public.spk_candidate_20270101 RENAME TO all_regulatory_fines_canonical;
  rebuilt := 0;
  FOR ix IN SELECT indexname FROM pg_indexes WHERE schemaname='public'
     AND tablename='canonical_before_spk_20270101' ORDER BY indexname LOOP
    rebuilt := rebuilt+1;
    EXECUTE format('ALTER INDEX public.%I RENAME TO %I',ix.indexname,'prior_spk_20270101_' || rebuilt);
    EXECUTE format('ALTER INDEX public.%I RENAME TO %I','spk_20270101_' || rebuilt,ix.indexname);
  END LOOP;
  EXECUTE 'CREATE OR REPLACE VIEW public.all_regulatory_fines_trusted AS ' || reader;
  IF EXISTS (SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid=d.objid
     WHERE d.refobjid=target AND r.ev_class=trusted)
    OR md5(pg_get_viewdef(trusted,true)) <> md5(reader) THEN
    RAISE EXCEPTION 'Trusted view was not rebound safely'; END IF;
  RAISE NOTICE 'Existing rows %, candidate rows %, indexes %', before_count,after_count,rebuilt;
END
$migration$;
