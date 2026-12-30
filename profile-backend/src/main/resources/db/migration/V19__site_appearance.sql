-- V19: the owner's theme settings (default look and custom-date schedule). One row, read and written
-- whole, so the document is JSON. The version is a save time in milliseconds: it only ever grows,
-- even after a database restore, so browsers can tell which copy is newer.
CREATE TABLE site_appearance (
  singleton  boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  version    bigint NOT NULL CHECK (version > 0),
  settings   jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Same lockdown as V13/V14.
ALTER TABLE site_appearance ENABLE ROW LEVEL SECURITY;

CREATE POLICY site_appearance_not_data_api ON site_appearance
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));

REVOKE ALL ON TABLE site_appearance FROM PUBLIC;

-- Plain Postgres (dev/test) has no such roles, so only touch the ones that exist.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE site_appearance FROM %I', r);
    END IF;
  END LOOP;
END
$$;
