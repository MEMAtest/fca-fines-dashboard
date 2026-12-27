-- Which licence a key carries. Existing keys keep the non-commercial label. Idempotent.
ALTER TABLE developer_api_keys ADD COLUMN IF NOT EXISTS licence_type TEXT NOT NULL DEFAULT 'non_commercial';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'developer_api_keys_licence_type_check') THEN
    ALTER TABLE developer_api_keys ADD CONSTRAINT developer_api_keys_licence_type_check
      CHECK (licence_type IN ('non_commercial', 'commercial'));
  END IF;
END $$;
