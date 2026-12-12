-- ============================================================================
-- Migration: 20261212_crew_pin_security.sql
-- Purpose  : Add 4-digit PIN authentication for crew requests (/request),
--            protect employees.pin_code from anon SELECT, enforce WIB H-1/H+14
--            and scheduled shift validation inside SECURITY DEFINER RPCs.
-- ============================================================================

-- 1. Add per-employee PIN column (default '1234' for existing rows)
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS pin_code VARCHAR(6) NOT NULL DEFAULT '1234';

-- 2. Strictly protect pin_code from anon column-level SELECT
REVOKE SELECT (pin_code) ON public.employees FROM anon;
REVOKE ALL ON public.employees FROM anon;
GRANT SELECT (id, name, division_id, is_active) ON public.employees TO anon;

-- 3. Close direct anon INSERT bypass on shift_requests; submissions must use RPC
REVOKE INSERT, UPDATE, DELETE ON public.shift_requests FROM anon;
DROP POLICY IF EXISTS "Anon insert pending shift_requests" ON public.shift_requests;

-- 4. RPC: Return upcoming (>= H+1 WIB) scheduled working dates for a crew member
CREATE OR REPLACE FUNCTION public.get_crew_swappable_dates(
  p_employee_id UUID
)
RETURNS TABLE (
  shift_date DATE,
  shift_code VARCHAR(20),
  branch_code VARCHAR(10),
  schedule_status VARCHAR(20)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_min_date DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date + 1;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.employees e
    WHERE e.id = p_employee_id
      AND e.is_active = TRUE
      AND e.is_backup = FALSE
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    se.shift_date,
    se.shift_code,
    se.branch_code,
    s.status AS schedule_status
  FROM public.shift_entries se
  INNER JOIN public.schedules s ON s.id = se.schedule_id
  WHERE se.employee_id = p_employee_id
    AND se.shift_date >= v_min_date
    AND UPPER(TRIM(se.shift_code)) NOT IN ('OFF', 'X')
  ORDER BY se.shift_date ASC;
END;
$$;

-- 5. RPC: Verify PIN, WIB date window, and schedule eligibility before insert
CREATE OR REPLACE FUNCTION public.submit_verified_shift_request(
  p_employee_id UUID,
  p_pin_code VARCHAR,
  p_request_type VARCHAR,
  p_target_date DATE,
  p_target_employee_id UUID,
  p_reason TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today_wib DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date;
  v_min_date DATE := v_today_wib + 1;
  v_max_off_date DATE := v_today_wib + 14;
  v_stored_pin VARCHAR(6);
  v_target_emp UUID := NULL;
  v_created_id UUID;
BEGIN
  IF p_request_type IS NULL OR p_request_type NOT IN ('OFF_REQUEST', 'SHIFT_SWAP') THEN
    RAISE EXCEPTION 'Jenis pengajuan tidak valid.';
  END IF;

  SELECT e.pin_code
  INTO v_stored_pin
  FROM public.employees e
  WHERE e.id = p_employee_id
    AND e.is_active = TRUE
    AND e.is_backup = FALSE;

  IF NOT FOUND OR p_pin_code IS NULL OR TRIM(p_pin_code) <> v_stored_pin THEN
    RAISE EXCEPTION 'PIN tidak valid. Periksa kembali PIN 4 digit kamu atau hubungi SPV.';
  END IF;

  IF p_target_date IS NULL OR p_target_date < v_min_date THEN
    RAISE EXCEPTION 'Pengajuan minimal dilakukan H-1 sebelum tanggal shift.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.shift_requests sr
    WHERE sr.employee_id = p_employee_id
      AND sr.target_date = p_target_date
      AND sr.status = 'PENDING'
  ) THEN
    RAISE EXCEPTION 'Kamu masih memiliki pengajuan PENDING pada tanggal tersebut.';
  END IF;

  IF p_request_type = 'OFF_REQUEST' THEN
    IF p_target_date > v_max_off_date THEN
      RAISE EXCEPTION 'Pengajuan Request OFF maksimal H+14 dari hari ini (WIB).';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.schedules s
      WHERE p_target_date BETWEEN s.start_date AND s.end_date
        AND s.status = 'APPROVED'
    ) THEN
      RAISE EXCEPTION 'Jadwal periode tersebut sudah disetujui Area Manager.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.shift_entries se
      WHERE se.employee_id = p_employee_id
        AND se.shift_date = p_target_date
        AND UPPER(TRIM(se.shift_code)) = 'OFF'
    ) THEN
      RAISE EXCEPTION 'Kamu sudah dijadwalkan OFF pada tanggal tersebut.';
    END IF;

    v_target_emp := NULL;
  ELSE
    IF p_target_employee_id IS NULL OR p_target_employee_id = p_employee_id THEN
      RAISE EXCEPTION 'Pilih rekan pengganti yang valid (bukan diri sendiri).';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.employees e
      WHERE e.id = p_target_employee_id
        AND e.is_active = TRUE
        AND e.is_backup = FALSE
    ) THEN
      RAISE EXCEPTION 'Rekan pengganti tidak ditemukan atau sudah tidak aktif.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.shift_entries se
      WHERE se.employee_id = p_employee_id
        AND se.shift_date = p_target_date
        AND UPPER(TRIM(se.shift_code)) NOT IN ('OFF', 'X')
    ) THEN
      RAISE EXCEPTION 'Tukar shift hanya bisa diajukan pada hari kamu terjadwal masuk kerja.';
    END IF;

    v_target_emp := p_target_employee_id;
  END IF;

  INSERT INTO public.shift_requests (
    employee_id,
    request_type,
    target_date,
    target_employee_id,
    reason,
    status
  )
  VALUES (
    p_employee_id,
    p_request_type,
    p_target_date,
    v_target_emp,
    NULLIF(TRIM(COALESCE(p_reason, '')), ''),
    'PENDING'
  )
  RETURNING id INTO v_created_id;

  RETURN v_created_id;
END;
$$;

-- 6. Grant RPC execution explicitly to anon and authenticated roles
REVOKE ALL ON FUNCTION public.get_crew_swappable_dates(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_crew_swappable_dates(UUID) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.submit_verified_shift_request(UUID, VARCHAR, VARCHAR, DATE, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_verified_shift_request(UUID, VARCHAR, VARCHAR, DATE, UUID, TEXT) TO anon, authenticated;
