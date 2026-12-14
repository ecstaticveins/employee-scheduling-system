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

-- 2b. Seed Master Jobdesks (Standard XXI Hierarchy)
INSERT INTO public.jobdesks (
  code, name, hierarchy_rank, employment_type, supervisor_role,
  default_division_name, can_cover_guide, baking_priority,
  default_shift_hint, is_outlet_schedulable, is_active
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
  INSERT INTO public.employees (division_id, jobdesk_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_cafe_id, j.id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('PUTRI',    'Lead Supervisor', FALSE, NULL, 1),
    ('CACA',     'Cashier',         FALSE, NULL, 2),
    ('NAZHWA',   'Cashier',         FALSE, NULL, 3),
    ('SHELA',    'Cashier',         FALSE, NULL, 4),
    ('DIMAS',    'Commies',         FALSE, NULL, 5),
    ('RIO',      'Commies',         FALSE, NULL, 6),
    ('IRAS',     'Mixologist',      FALSE, NULL, 7),
    ('(BACKUP)', 'Cashier',         TRUE,  'X',  8)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  LEFT JOIN public.jobdesks j ON LOWER(j.name) = LOWER(v.jobdesk)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_cafe_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- GUIDE (2 Regular + 1 Backup)
  INSERT INTO public.employees (division_id, jobdesk_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_guide_id, j.id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('LULUK',    'Guide', FALSE, NULL, 1),
    ('ELA',      'Guide', FALSE, NULL, 2),
    ('(BACKUP)', 'Guide', TRUE,  'X',  3)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  LEFT JOIN public.jobdesks j ON LOWER(j.name) = LOWER(v.jobdesk)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_guide_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- TEKNIKAL & SECURITY (4 Regular + 1 Backup)
  INSERT INTO public.employees (division_id, jobdesk_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_teknikal_id, j.id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('AKBAR',    'Supervisor',         FALSE, NULL,   1),
    ('ELBI',     'Team Lead Teknikal', FALSE, NULL,   2),
    ('NAFIUL',   'Teknikal',           FALSE, NULL,   3),
    ('ANDI',     'Security',           FALSE, 'FULL', 4),
    ('(BACKUP)', 'Teknikal',           TRUE,  'X',    5)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  LEFT JOIN public.jobdesks j ON LOWER(j.name) = LOWER(v.jobdesk)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_teknikal_id AND e.name = v.name AND e.is_backup = v.is_backup
  );

  -- CLEANING (4 Regular)
  INSERT INTO public.employees (division_id, jobdesk_id, name, jobdesk, is_backup, default_shift, sort_order)
  SELECT v_cleaning_id, j.id, v.name, v.jobdesk, v.is_backup, v.default_shift, v.sort_order
  FROM (VALUES
    ('EKA',   'Cleaning', FALSE, NULL, 1),
    ('ALFAN', 'Cleaning', FALSE, NULL, 2),
    ('RETA',  'Cleaning', FALSE, NULL, 3),
    ('HADI',  'Cleaning', FALSE, NULL, 4)
  ) AS v(name, jobdesk, is_backup, default_shift, sort_order)
  LEFT JOIN public.jobdesks j ON LOWER(j.name) = LOWER(v.jobdesk)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.division_id = v_cleaning_id AND e.name = v.name AND e.is_backup = v.is_backup
  );
END $$;
