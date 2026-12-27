/*
# Camera Test Lab schema

1. Plain-English summary
Stores camera-test sessions: each run groups a set of test results, captured
sample metadata, and final scores. Settings for thresholds live in one row.

2. New Tables
- `test_runs` — one row per test run (quick/full), with device info and scores.
- `test_results` — one row per test case within a run (pass/fail/skip, timing, notes).
- `samples` — captured photo/video metadata per test result, optional downscaled
  image data (data URL), quality metrics and AI/heuristic findings.
- `app_settings` — single-row configuration (thresholds, distance standards, privacy).

3. Security
- RLS enabled on all tables.
- No sign-in in this app: policies target `anon, authenticated` and allow full CRUD
  because the data is intentionally single-tenant/local-user test data.
- Explicit GRANTs for `anon, authenticated` (and service_role for potential future
  server-side access).

4. Notes
- Captured images are stored downscaled (max ~1280px JPEG) as base64 data URLs to
  keep rows small; video is metadata-only.
*/

CREATE TABLE IF NOT EXISTS test_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_type text NOT NULL DEFAULT 'full',
  device_info jsonb NOT NULL DEFAULT '{}',
  inventory jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'in_progress',
  scores jsonb,
  overall_score numeric,
  notes text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS test_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  test_key text NOT NULL,
  title text NOT NULL,
  category text NOT NULL,
  camera_id text,
  mode text,
  requested jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending',
  measured_ms numeric,
  error_type text,
  notes text,
  attempt int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  result_id uuid REFERENCES test_results(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'photo',
  data_url text,
  metadata jsonb NOT NULL DEFAULT '{}',
  quality jsonb NOT NULL DEFAULT '{}',
  findings jsonb NOT NULL DEFAULT '[]',
  verdict text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE test_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON test_runs TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON test_results TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON samples TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON app_settings TO anon, authenticated;

DROP POLICY IF EXISTS "runs_crud" ON test_runs;
CREATE POLICY "runs_crud" ON test_runs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "results_crud" ON test_results;
CREATE POLICY "results_crud" ON test_results FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "samples_crud" ON samples;
CREATE POLICY "samples_crud" ON samples FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "settings_rw" ON app_settings;
CREATE POLICY "settings_rw" ON app_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
