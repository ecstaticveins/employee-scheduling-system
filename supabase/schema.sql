-- ============================================================================
-- XXI Shift Planner (TSM Rungkut) — PostgreSQL Schema & RLS for Supabase
-- ============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Function: Auto-update `updated_at` timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 2. Master Branches (Home Branch & BKO Locations)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  code VARCHAR(10) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  is_home_branch BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure only one home branch can be marked TRUE
CREATE UNIQUE INDEX IF NOT EXISTS idx_single_home_branch
  ON public.branches (is_home_branch)
  WHERE is_home_branch = TRUE;

-- ----------------------------------------------------------------------------
-- 3. Master Divisions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) NOT NULL UNIQUE,
  sort_order INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3b. Master Jobdesks (Normalized XXI Hierarchy & Operational Role Metadata)
-- ----------------------------------------------------------------------------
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
  baking_priority INT DEFAULT NULL,
  default_shift_hint VARCHAR(20) DEFAULT NULL,
  is_outlet_schedulable BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobdesks_rank_name
  ON public.jobdesks (hierarchy_rank, name);

CREATE TRIGGER set_jobdesks_updated_at
  BEFORE UPDATE ON public.jobdesks
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Master Employees & Backup Slots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES public.divisions(id) ON DELETE CASCADE,
  jobdesk_id UUID REFERENCES public.jobdesks(id) ON DELETE SET NULL,
  name VARCHAR(100) NOT NULL,
  jobdesk VARCHAR(50) NOT NULL,
  is_backup BOOLEAN NOT NULL DEFAULT FALSE,
  default_shift VARCHAR(20) DEFAULT NULL, -- e.g., 'FULL' for Security, 'X' for Backup slots
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_division_sort
  ON public.employees (division_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_employees_jobdesk_id
  ON public.employees (jobdesk_id);

-- ----------------------------------------------------------------------------
-- 5. Weekly Schedules (Header)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_date DATE NOT NULL UNIQUE,
  end_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'REVIEW_AM', 'APPROVED')),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedule_is_monday CHECK (EXTRACT(ISODOW FROM start_date) = 1),
  CONSTRAINT chk_schedule_seven_days CHECK (end_date - start_date = 6)
);

CREATE TRIGGER set_schedules_updated_at
  BEFORE UPDATE ON public.schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Daily Shift Entries (Matrix Cells)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shift_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  shift_date DATE NOT NULL,
  shift_code VARCHAR(20) NOT NULL, -- 'P', 'M', 'S', 'HP', 'HP/S', 'MOD', 'FULL', 'OFF', 'X', 'P (Guide)', or BKO code
  branch_code VARCHAR(10) NOT NULL DEFAULT 'TSM'
    REFERENCES public.branches(code) ON UPDATE CASCADE,
  is_auto_filled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_schedule_employee_date UNIQUE (schedule_id, employee_id, shift_date)
);

CREATE INDEX IF NOT EXISTS idx_shift_entries_schedule
  ON public.shift_entries (schedule_id);

CREATE INDEX IF NOT EXISTS idx_shift_entries_employee_date
  ON public.shift_entries (employee_id, shift_date);

CREATE INDEX IF NOT EXISTS idx_shift_entries_date
  ON public.shift_entries (shift_date);

CREATE TRIGGER set_shift_entries_updated_at
  BEFORE UPDATE ON public.shift_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Daily Tasks (e.g., BAKING PIC for Cafe)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
  task_date DATE NOT NULL,
  task_name VARCHAR(50) NOT NULL DEFAULT 'BAKING',
  employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_schedule_task_date UNIQUE (schedule_id, task_date, task_name)
);

CREATE INDEX IF NOT EXISTS idx_daily_tasks_schedule
  ON public.daily_tasks (schedule_id);

-- ----------------------------------------------------------------------------
-- 8. Shift & Off Requests (Phase 3 — Crew Self-Service Portal)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shift_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  request_type VARCHAR(20) NOT NULL
    CHECK (request_type IN ('OFF_REQUEST', 'SHIFT_SWAP')),
  target_date DATE NOT NULL,
  target_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shift_requests_date_status
  ON public.shift_requests (target_date, status);

CREATE TRIGGER set_shift_requests_updated_at
  BEFORE UPDATE ON public.shift_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Row Level Security (RLS)
-- Only authenticated SPV users created in Supabase Auth can access/modify data.
-- ----------------------------------------------------------------------------
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobdesks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_requests ENABLE ROW LEVEL SECURITY;

-- Policies for authenticated users
CREATE POLICY "Authenticated full access on branches"
  ON public.branches FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on divisions"
  ON public.divisions FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on jobdesks"
  ON public.jobdesks FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on employees"
  ON public.employees FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on schedules"
  ON public.schedules FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on shift_entries"
  ON public.shift_entries FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on daily_tasks"
  ON public.daily_tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access on shift_requests"
  ON public.shift_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);
