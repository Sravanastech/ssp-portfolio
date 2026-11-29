-- V18: first-party telemetry (Core Web Vitals, browser errors, server 5xx). No IDs, no IPs, no cookies.
CREATE TABLE telemetry_event (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        varchar(16) NOT NULL CHECK (kind IN ('vital', 'error', 'server_error')),
  name        varchar(64) NULL,
  value       double precision NULL,
  rating      varchar(20) NULL,
  path        varchar(200) NULL,
  message     varchar(300) NULL,
  source      varchar(200) NULL,
  line        int NULL,
  col         int NULL,
  stack       varchar(2000) NULL,
  fingerprint varchar(16) NULL,
  release     varchar(40) NULL,
  device      varchar(10) NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telemetry_event_kind_time ON telemetry_event(kind, created_at);

-- Same lockdown as V13/V14.
ALTER TABLE telemetry_event ENABLE ROW LEVEL SECURITY;

CREATE POLICY telemetry_event_not_data_api ON telemetry_event
  USING (current_user NOT IN ('anon', 'authenticated'))
  WITH CHECK (current_user NOT IN ('anon', 'authenticated'));

REVOKE ALL ON TABLE telemetry_event FROM PUBLIC;

-- Plain Postgres (dev/test) has no such roles, so only touch the ones that exist.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE telemetry_event FROM %I', r);
    END IF;
  END LOOP;
END
$$;
