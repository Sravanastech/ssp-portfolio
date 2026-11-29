-- V17: backend hardening. Part 1 finishes the V12/V13/V14/V15 lockdown for the remaining public-schema tables, so the Supabase
-- Data API (anon / authenticated) can never read or write them. The table owner bypasses RLS; the
-- policies let a separate runtime role keep working while anon/authenticated can never match them.
ALTER TABLE content_revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY content_revision_not_data_api ON content_revision
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));
CREATE POLICY site_state_not_data_api ON site_state
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));
CREATE POLICY media_not_data_api ON media
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));
CREATE POLICY publication_jobs_not_data_api ON publication_jobs
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));
CREATE POLICY job_runs_not_data_api ON job_runs
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));

REVOKE ALL ON TABLE content_revision, site_state, media, publication_jobs, job_runs FROM PUBLIC;

-- Plain Postgres (dev/test) has no such roles, so only touch the ones that exist.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE content_revision, site_state, media, publication_jobs, job_runs FROM %I', r);
      EXECUTE format('REVOKE ALL ON TABLE flyway_schema_history FROM %I', r);
    END IF;
  END LOOP;
END
$$;

-- Reply idempotency: a client-supplied key makes a retried/double-clicked reply return the
-- original result instead of sending a second email.
ALTER TABLE inquiry_replies ADD COLUMN idempotency_key varchar(128) NULL;
CREATE UNIQUE INDEX inquiry_replies_idempotency
  ON inquiry_replies(author_id, inquiry_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
