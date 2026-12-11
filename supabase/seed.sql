-- ============================================================================
-- XXI Shift Planner (TSM Rungkut) — Initial Master Seed Data
-- Idempotent script: safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

-- 1. Seed Branches (TSM Rungkut as Home Branch + common BKO branches)
INSERT INTO public.branches (code, name, is_home_branch, is_active)
VALUES
  ('TSM', 'XXI Transmart Rungkut', TRUE, TRUE),
  ('RYL', 'XXI Royal Plaza', FALSE, TRUE),
  ('NGL', 'XXI Transmart Ngagel', FALSE, TRUE)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  is_home_branch = EXCLUDED.is_home_branch;

-- 2. Seed Divisions
INSERT INTO public.divisions (name, sort_order)
VALUES
  ('CAFE', 1),
  ('GUIDE', 2),
  ('TEKNIKAL & SECURITY', 3),
  ('CLEANING', 4)
ON CONFLICT (name) DO UPDATE SET
  sort_order = EXCLUDED.sort_order;

-- 3. Seed 17 Regular Employees + 3 Backup Slots (TSM Rungkut)
DO $$
DECLARE
  v_cafe_id UUID;
  v_guide_id UUID;
  v_teknikal_id UUID;
  v_cleaning_id UUID;
BEGIN
  SELECT id INTO v_cafe_id FROM public.divisions WHERE name = 'CAFE';
  SELECT id INTO v_guide_id FROM public.divisions WHERE name = 'GUIDE';
  SELECT id INTO v_teknikal_id FROM public.divisions WHERE name = 'TEKNIKAL & SECURITY';
  SELECT id INTO v_cleaning_id FROM public.divisions WHERE name = 'CLEANING';

  -- CAFE (7 Regular + 1 Backup)
  INSERT INTO public.employees (division_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_cafe_id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('PUTRI',    'Supervisor',  FALSE, NULL, 1),
    ('CACA',     'Cashier',     FALSE, NULL, 2),
    ('NAZHWA',   'Cashier',     FALSE, NULL, 3),
    ('SHELA',    'Cashier',     FALSE, NULL, 4),
    ('DIMAS',    'Commies',     FALSE, NULL, 5),
    ('RIO',      'Commies',     FALSE, NULL, 6),
    ('IRAS',     'Mixologist',  FALSE, NULL, 7),
    ('(BACKUP)', 'Backup Cafe', TRUE,  'X',  8)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_cafe_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- GUIDE (2 Regular + 1 Backup)
  INSERT INTO public.employees (division_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_guide_id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('LULUK',    'Guide', FALSE, NULL, 1),
    ('ELA',      'Guide', FALSE, NULL, 2),
    ('(BACKUP)', 'Guide', TRUE,  'X',  3)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_guide_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- TEKNIKAL & SECURITY (4 Regular + 1 Backup)
  INSERT INTO public.employees (division_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_teknikal_id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('AKBAR',    'Supervisor',          FALSE, NULL,   1),
    ('ELBI',     'Team Lead Teknikal',  FALSE, NULL,   2),
    ('NAFIUL',   'Teknikal',            FALSE, NULL,   3),
    ('ANDI',     'Security',            FALSE, 'FULL', 4),
    ('(BACKUP)', 'Teknikal',            TRUE,  'X',    5)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_teknikal_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- CLEANING (4 Regular)
  INSERT INTO public.employees (division_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_cleaning_id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('EKA',   'Cleaning', FALSE, NULL, 1),
    ('ALFAN', 'Cleaning', FALSE, NULL, 2),
    ('RETA',  'Cleaning', FALSE, NULL, 3),
    ('HADI',  'Cleaning', FALSE, NULL, 4)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_cleaning_id AND e.name = v.name AND e.is_backup = v.is_backup
  );
END $$;
