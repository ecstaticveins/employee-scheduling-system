-- ============================================================================
-- Migration: 20261214_jobdesks_master.sql
-- Purpose  : Introduce normalized master table `public.jobdesks` with full
--            XXI hierarchy & operational scheduling metadata (eliminating
--            hardcoded employee names/is_leader logic), add `employees.jobdesk_id`,
--            keep `employees.jobdesk` synchronized, and backfill existing rows.
-- ============================================================================

-- 1. Create Master Jobdesks Table
CREATE TABLE IF NOT EXISTS public.jobdesks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(60) NOT NULL UNIQUE,
  hierarchy_rank INT NOT NULL DEFAULT 80,
  employment_type VARCHAR(20) NOT NULL DEFAULT 'CREW'
    CHECK (
      employment_type IN (
        'MANAGEMENT',
        'SUPERVISORY',
        'COORDINATOR',
        'CREW',
        'DAILY_WORKER',
        'OUTSOURCING'
      )
    ),
  supervisor_role VARCHAR(20) DEFAULT NULL
    CHECK (supervisor_role IS NULL OR supervisor_role IN ('LEAD', 'SUPPORT')),
  default_division_name VARCHAR(50) DEFAULT NULL,
  can_cover_guide BOOLEAN NOT NULL DEFAULT FALSE,
  baking_priority INT DEFAULT NULL, -- 1 = utama (Commies/Mixologist), 2 = cadangan (Cashier/Kepala Kasir)
  default_shift_hint VARCHAR(20) DEFAULT NULL,
  is_outlet_schedulable BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobdesks_rank_name
  ON public.jobdesks (hierarchy_rank, name);

DROP TRIGGER IF EXISTS set_jobdesks_updated_at ON public.jobdesks;
CREATE TRIGGER set_jobdesks_updated_at
  BEFORE UPDATE ON public.jobdesks
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.jobdesks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated full access on jobdesks" ON public.jobdesks;
CREATE POLICY "Authenticated full access on jobdesks"
  ON public.jobdesks FOR ALL TO authenticated USING (true) WITH CHECK (true);

REVOKE ALL ON public.jobdesks FROM anon;

-- 2. Seed Standard Cinema XXI Hierarchy (Top = Highest, Bottom = Operational/Outsourcing)
INSERT INTO public.jobdesks (
  code,
  name,
  hierarchy_rank,
  employment_type,
  supervisor_role,
  default_division_name,
  can_cover_guide,
  baking_priority,
  default_shift_hint,
  is_outlet_schedulable,
  is_active
)
VALUES
  ('REGIONAL_MANAGER', 'Regional Manager (RM)', 10,  'MANAGEMENT',   NULL,      NULL,                  FALSE, NULL, NULL,   FALSE, TRUE),
  ('AREA_MANAGER',     'Area Manager (AM)',     20,  'MANAGEMENT',   NULL,      NULL,                  FALSE, NULL, NULL,   FALSE, TRUE),
  ('MANAGER',          'Manager',               30,  'MANAGEMENT',   'LEAD',    NULL,                  FALSE, NULL, NULL,   TRUE,  TRUE),
  ('ASSISTANT_MANAGER','Assistant Manager',     40,  'MANAGEMENT',   'LEAD',    'CAFE',                FALSE, NULL, NULL,   TRUE,  TRUE),
  ('LEAD_SUPERVISOR',  'Lead Supervisor',       50,  'SUPERVISORY',  'LEAD',    'CAFE',                FALSE, NULL, NULL,   TRUE,  TRUE),
  ('SUPERVISOR',       'Supervisor',            60,  'SUPERVISORY',  'SUPPORT', 'TEKNIKAL & SECURITY', FALSE, NULL, NULL,   TRUE,  TRUE),
  ('TEAM_LEAD_TEKNIKAL','Team Lead Teknikal',   70,  'COORDINATOR',  NULL,      'TEKNIKAL & SECURITY', FALSE, NULL, NULL,   TRUE,  TRUE),
  ('KEPALA_KASIR',     'Kepala Kasir',          75,  'COORDINATOR',  NULL,      'CAFE',                TRUE,  2,    NULL,   TRUE,  TRUE),
  ('CASHIER',          'Cashier',               80,  'CREW',         NULL,      'CAFE',                TRUE,  2,    NULL,   TRUE,  TRUE),
  ('MIXOLOGIST',       'Mixologist',            81,  'CREW',         NULL,      'CAFE',                FALSE, 1,    NULL,   TRUE,  TRUE),
  ('COMMIES',          'Commies',               82,  'CREW',         NULL,      'CAFE',                FALSE, 1,    NULL,   TRUE,  TRUE),
  ('GUIDE',            'Guide',                 83,  'CREW',         NULL,      'GUIDE',               TRUE,  NULL, NULL,   TRUE,  TRUE),
  ('TEKNIKAL',         'Teknikal',              84,  'CREW',         NULL,      'TEKNIKAL & SECURITY', FALSE, NULL, NULL,   TRUE,  TRUE),
  ('DAILY_WORKER',     'Daily Worker',          90,  'DAILY_WORKER', NULL,      NULL,                  FALSE, NULL, NULL,   TRUE,  TRUE),
  ('SECURITY',         'Security',              100, 'OUTSOURCING',  NULL,      'TEKNIKAL & SECURITY', FALSE, NULL, 'FULL', TRUE,  TRUE),
  ('CLEANING',         'Cleaning',              101, 'OUTSOURCING',  NULL,      'CLEANING',            FALSE, NULL, NULL,   TRUE,  TRUE)
ON CONFLICT (code) DO NOTHING;

-- 3. Add nullable FK jobdesk_id on employees (retaining synchronized `jobdesk` label)
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS jobdesk_id UUID REFERENCES public.jobdesks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_employees_jobdesk_id
  ON public.employees (jobdesk_id);

-- 4. Keep employees.jobdesk label in sync with jobdesks.name
CREATE OR REPLACE FUNCTION public.sync_employee_jobdesk_name()
RETURNS TRIGGER AS $$
DECLARE
  v_jobdesk_name VARCHAR(60);
BEGIN
  IF NEW.jobdesk_id IS NOT NULL THEN
    SELECT name INTO v_jobdesk_name
    FROM public.jobdesks
    WHERE id = NEW.jobdesk_id;

    IF v_jobdesk_name IS NOT NULL THEN
      NEW.jobdesk := v_jobdesk_name;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_employee_jobdesk_name ON public.employees;
CREATE TRIGGER trg_sync_employee_jobdesk_name
  BEFORE INSERT OR UPDATE OF jobdesk_id ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_employee_jobdesk_name();

CREATE OR REPLACE FUNCTION public.propagate_jobdesk_name_to_employees()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.employees
    SET jobdesk = NEW.name
    WHERE jobdesk_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_propagate_jobdesk_name ON public.jobdesks;
CREATE TRIGGER trg_propagate_jobdesk_name
  AFTER UPDATE OF name ON public.jobdesks
  FOR EACH ROW
  EXECUTE FUNCTION public.propagate_jobdesk_name_to_employees();

-- 5. Safe Backfill of Existing TSM Rungkut Employees
DO $$
DECLARE
  v_lead_spv_id UUID;
  v_support_spv_id UUID;
  v_cashier_id UUID;
  v_cafe_div_id UUID;
BEGIN
  SELECT id INTO v_lead_spv_id FROM public.jobdesks WHERE code = 'LEAD_SUPERVISOR';
  SELECT id INTO v_support_spv_id FROM public.jobdesks WHERE code = 'SUPERVISOR';
  SELECT id INTO v_cashier_id FROM public.jobdesks WHERE code = 'CASHIER';
  SELECT id INTO v_cafe_div_id FROM public.divisions WHERE UPPER(TRIM(name)) = 'CAFE';

  -- Putri (or Cafe Supervisor) -> Lead Supervisor
  IF v_lead_spv_id IS NOT NULL THEN
    UPDATE public.employees e
    SET jobdesk_id = v_lead_spv_id,
        jobdesk = 'Lead Supervisor'
    WHERE e.jobdesk_id IS NULL
      AND LOWER(TRIM(e.jobdesk)) = 'supervisor'
      AND (
        UPPER(TRIM(e.name)) = 'PUTRI'
        OR (v_cafe_div_id IS NOT NULL AND e.division_id = v_cafe_div_id)
      );
  END IF;

  -- Remaining Supervisor rows (e.g., Akbar) -> Supervisor (Support)
  IF v_support_spv_id IS NOT NULL THEN
    UPDATE public.employees e
    SET jobdesk_id = v_support_spv_id,
        jobdesk = 'Supervisor'
    WHERE e.jobdesk_id IS NULL
      AND LOWER(TRIM(e.jobdesk)) = 'supervisor';
  END IF;

  -- Legacy 'Backup Cafe' slot -> Cashier (is_backup stays TRUE, default_shift stays 'X')
  IF v_cashier_id IS NOT NULL THEN
    UPDATE public.employees e
    SET jobdesk_id = v_cashier_id,
        jobdesk = 'Cashier'
    WHERE e.jobdesk_id IS NULL
      AND LOWER(TRIM(e.jobdesk)) IN ('backup cafe', 'backup');
  END IF;

  -- All remaining exact/case-insensitive matches (Cashier, Commies, Mixologist, Guide, Team Lead Teknikal, Teknikal, Security, Cleaning)
  UPDATE public.employees e
  SET jobdesk_id = j.id,
      jobdesk = j.name
  FROM public.jobdesks j
  WHERE e.jobdesk_id IS NULL
    AND LOWER(TRIM(e.jobdesk)) = LOWER(TRIM(j.name));
END $$;
