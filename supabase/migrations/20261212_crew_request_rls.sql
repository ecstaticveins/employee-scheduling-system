-- ============================================================================
-- Migration: 20261212_crew_request_rls.sql
-- Purpose  : Allow unauthenticated (anon) crew access for /request self-service
--            portal without exposing schedules or shift_entries.
-- ============================================================================

-- 1. Restrict anon privileges explicitly across sensitive operational tables
REVOKE ALL ON public.schedules FROM anon;
REVOKE ALL ON public.shift_entries FROM anon;
REVOKE ALL ON public.daily_tasks FROM anon;
REVOKE ALL ON public.branches FROM anon;

-- 2. Allow anon SELECT only on active non-backup employees (restricted columns)
REVOKE ALL ON public.employees FROM anon;
GRANT SELECT (id, name, division_id, is_active) ON public.employees TO anon;

DROP POLICY IF EXISTS "Anon read active regular employees" ON public.employees;
CREATE POLICY "Anon read active regular employees"
  ON public.employees
  FOR SELECT
  TO anon
  USING (is_active = TRUE AND is_backup = FALSE);

-- 3. Allow anon SELECT on division names/sort order for grouping crew names
REVOKE ALL ON public.divisions FROM anon;
GRANT SELECT (id, name, sort_order) ON public.divisions TO anon;

DROP POLICY IF EXISTS "Anon read divisions" ON public.divisions;
CREATE POLICY "Anon read divisions"
  ON public.divisions
  FOR SELECT
  TO anon
  USING (TRUE);

-- 4. Allow anon INSERT (status = 'PENDING' only) and SELECT on shift_requests
REVOKE ALL ON public.shift_requests FROM anon;
GRANT SELECT, INSERT ON public.shift_requests TO anon;

DROP POLICY IF EXISTS "Anon insert pending shift_requests" ON public.shift_requests;
CREATE POLICY "Anon insert pending shift_requests"
  ON public.shift_requests
  FOR INSERT
  TO anon
  WITH CHECK (status = 'PENDING');

DROP POLICY IF EXISTS "Anon read shift_requests" ON public.shift_requests;
CREATE POLICY "Anon read shift_requests"
  ON public.shift_requests
  FOR SELECT
  TO anon
  USING (TRUE);
