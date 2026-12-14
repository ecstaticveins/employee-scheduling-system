"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

interface ActionResult<T = void> {
  error?: string;
  data?: T;
}

export interface EmployeeInput {
  name: string;
  jobdesk: string;
  jobdesk_id?: string | null;
  division_id: string;
  is_backup: boolean;
  default_shift: string | null;
  sort_order: number;
  pin_code?: string;
}

const VALID_EMPLOYMENT_TYPES = new Set([
  "MANAGEMENT",
  "SUPERVISORY",
  "COORDINATOR",
  "CREW",
  "DAILY_WORKER",
  "OUTSOURCING",
]);

export interface JobdeskInput {
  name: string;
  hierarchy_rank: number;
  employment_type: string;
  supervisor_role: "LEAD" | "SUPPORT" | null;
  default_division_name: string | null;
  can_cover_guide: boolean;
  baking_priority: number | null;
  default_shift_hint: string | null;
  is_outlet_schedulable: boolean;
}

function buildJobdeskCode(name: string): string {
  const normalized = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (normalized || "JOBDESK").slice(0, 44);
}

function sanitizePinCode(
  value: string | undefined,
  isBackup: boolean
): { pin: string; error?: string } {
  const trimmed = (value ?? "").trim();
  if (isBackup) {
    return { pin: /^\d{4}$/.test(trimmed) ? trimmed : "1234" };
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return {
      pin: "",
      error: "PIN portal kru wajib terdiri dari tepat 4 digit angka (0–9).",
    };
  }
  return { pin: trimmed };
}

export interface BranchInput {
  code: string;
  name: string;
}

function sanitizeDefaultShift(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

export async function createEmployeeAction(
  input: EmployeeInput
): Promise<ActionResult> {
  const name = input.name.trim();
  const jobdeskInput = input.jobdesk.trim();
  const jobdeskId = (input.jobdesk_id ?? "").trim() || null;
  const divisionId = input.division_id.trim();
  const sortOrder = Number.isFinite(input.sort_order)
    ? Math.max(1, Math.round(input.sort_order))
    : 1;

  if (!name || (!jobdeskId && !jobdeskInput) || !divisionId) {
    return { error: "Nama, jobdesk, dan divisi karyawan wajib diisi." };
  }

  const { pin, error: pinError } = sanitizePinCode(
    input.pin_code,
    Boolean(input.is_backup)
  );
  if (pinError) {
    return { error: pinError };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  let resolvedJobdeskId: string | null = jobdeskId;
  let resolvedJobdeskName = jobdeskInput;

  if (jobdeskId) {
    const { data: jd, error: jdError } = await supabase
      .from("jobdesks")
      .select("id, name")
      .eq("id", jobdeskId)
      .maybeSingle();

    if (jdError || !jd) {
      return { error: "Jobdesk yang dipilih tidak ditemukan di master data." };
    }
    resolvedJobdeskId = jd.id;
    resolvedJobdeskName = jd.name;
  }

  const { error } = await supabase.from("employees").insert({
    name,
    jobdesk: resolvedJobdeskName,
    jobdesk_id: resolvedJobdeskId,
    division_id: divisionId,
    is_backup: Boolean(input.is_backup),
    default_shift: sanitizeDefaultShift(input.default_shift),
    sort_order: sortOrder,
    pin_code: pin,
    is_active: true,
  });

  if (error) {
    return { error: "Gagal menambahkan data kru baru. Silakan coba lagi." };
  }

  revalidatePath("/settings");
  revalidatePath("/analytics");
  revalidatePath("/");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function updateEmployeeAction(
  employeeId: string,
  input: EmployeeInput
): Promise<ActionResult> {
  const name = input.name.trim();
  const jobdeskInput = input.jobdesk.trim();
  const jobdeskId = (input.jobdesk_id ?? "").trim() || null;
  const divisionId = input.division_id.trim();
  const sortOrder = Number.isFinite(input.sort_order)
    ? Math.max(1, Math.round(input.sort_order))
    : 1;

  if (!name || (!jobdeskId && !jobdeskInput) || !divisionId) {
    return { error: "Nama, jobdesk, dan divisi karyawan wajib diisi." };
  }

  const { pin, error: pinError } = sanitizePinCode(
    input.pin_code,
    Boolean(input.is_backup)
  );
  if (pinError) {
    return { error: pinError };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  let resolvedJobdeskId: string | null = jobdeskId;
  let resolvedJobdeskName = jobdeskInput;

  if (jobdeskId) {
    const { data: jd, error: jdError } = await supabase
      .from("jobdesks")
      .select("id, name")
      .eq("id", jobdeskId)
      .maybeSingle();

    if (jdError || !jd) {
      return { error: "Jobdesk yang dipilih tidak ditemukan di master data." };
    }
    resolvedJobdeskId = jd.id;
    resolvedJobdeskName = jd.name;
  }

  const { error } = await supabase
    .from("employees")
    .update({
      name,
      jobdesk: resolvedJobdeskName,
      jobdesk_id: resolvedJobdeskId,
      division_id: divisionId,
      is_backup: Boolean(input.is_backup),
      default_shift: sanitizeDefaultShift(input.default_shift),
      sort_order: sortOrder,
      pin_code: pin,
    })
    .eq("id", employeeId);

  if (error) {
    return { error: "Gagal memperbarui data kru." };
  }

  revalidatePath("/settings");
  revalidatePath("/analytics");
  revalidatePath("/");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function toggleEmployeeActiveAction(
  employeeId: string,
  nextActive: boolean
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  // Only updates is_active flag; never deletes historical shift_entries.
  const { error } = await supabase
    .from("employees")
    .update({ is_active: nextActive })
    .eq("id", employeeId);

  if (error) {
    return { error: "Gagal mengubah status aktif karyawan." };
  }

  revalidatePath("/settings");
  revalidatePath("/analytics");
  revalidatePath("/");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function createBranchAction(
  input: BranchInput
): Promise<ActionResult> {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();

  if (!code || !name) {
    return { error: "Kode cabang dan nama cabang wajib diisi." };
  }
  if (!/^[A-Z0-9_-]{2,10}$/.test(code)) {
    return {
      error:
        "Kode cabang harus 2–10 karakter huruf/angka tanpa spasi (contoh: PTC, TP3).",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase.from("branches").insert({
    code,
    name,
    is_home_branch: false,
    is_active: true,
  });

  if (error) {
    if (
      error.code === "23505" ||
      error.message.toLowerCase().includes("duplicate")
    ) {
      return { error: `Kode cabang "${code}" sudah terdaftar.` };
    }
    return { error: "Gagal menambahkan cabang luar baru." };
  }

  revalidatePath("/settings");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function toggleBranchActiveAction(
  code: string,
  nextActive: boolean
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { data: branch, error: fetchError } = await supabase
    .from("branches")
    .select("code, is_home_branch")
    .eq("code", code)
    .maybeSingle();

  if (fetchError || !branch) {
    return { error: "Cabang tidak ditemukan." };
  }

  if (branch.is_home_branch && !nextActive) {
    return {
      error: "Home Branch (TSM) dikunci dan tidak dapat dinonaktifkan.",
    };
  }

  const { error } = await supabase
    .from("branches")
    .update({ is_active: nextActive })
    .eq("code", code);

  if (error) {
    return { error: "Gagal mengubah status cabang." };
  }

  revalidatePath("/settings");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function updateEmployeePinAction(
  employeeId: string,
  nextPin: string
): Promise<ActionResult<{ pin_code: string }>> {
  const trimmedPin = nextPin.trim();
  if (!/^\d{4}$/.test(trimmedPin)) {
    return { error: "PIN portal kru wajib terdiri dari tepat 4 digit angka." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase
    .from("employees")
    .update({ pin_code: trimmedPin })
    .eq("id", employeeId)
    .eq("is_backup", false);

  if (error) {
    return { error: "Gagal memperbarui PIN kru." };
  }

  revalidatePath("/settings");
  return { data: { pin_code: trimmedPin } };
}

function sanitizeJobdeskPayload(input: JobdeskInput): {
  error?: string;
  values?: {
    name: string;
    hierarchy_rank: number;
    employment_type: string;
    supervisor_role: "LEAD" | "SUPPORT" | null;
    default_division_name: string | null;
    can_cover_guide: boolean;
    baking_priority: number | null;
    default_shift_hint: string | null;
    is_outlet_schedulable: boolean;
  };
} {
  const name = input.name.trim();
  if (!name) {
    return { error: "Nama jobdesk wajib diisi." };
  }

  const hierarchy_rank = Number.isFinite(input.hierarchy_rank)
    ? Math.max(1, Math.min(999, Math.round(input.hierarchy_rank)))
    : 80;
  const employment_type = VALID_EMPLOYMENT_TYPES.has(input.employment_type)
    ? input.employment_type
    : "CREW";
  const supervisor_role =
    input.supervisor_role === "LEAD" || input.supervisor_role === "SUPPORT"
      ? input.supervisor_role
      : null;
  const default_division_name = input.default_division_name?.trim() || null;
  const baking_priority =
    input.baking_priority === 1 || input.baking_priority === 2
      ? input.baking_priority
      : null;
  const default_shift_hint = sanitizeDefaultShift(input.default_shift_hint);

  return {
    values: {
      name,
      hierarchy_rank,
      employment_type,
      supervisor_role,
      default_division_name,
      can_cover_guide: Boolean(input.can_cover_guide),
      baking_priority,
      default_shift_hint,
      is_outlet_schedulable: Boolean(input.is_outlet_schedulable),
    },
  };
}

export async function createJobdeskAction(
  input: JobdeskInput
): Promise<ActionResult> {
  const parsed = sanitizeJobdeskPayload(input);
  if (parsed.error || !parsed.values) {
    return { error: parsed.error ?? "Data jobdesk tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const baseCode = buildJobdeskCode(parsed.values.name);
  let attemptCode = baseCode;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { error } = await supabase.from("jobdesks").insert({
      code: attemptCode,
      ...parsed.values,
      is_active: true,
    });

    if (!error) {
      revalidatePath("/settings");
      revalidatePath("/analytics");
      revalidatePath("/");
      revalidatePath("/schedule/[id]", "page");
      return {};
    }

    if (
      error.code === "23505" &&
      error.message.toLowerCase().includes("code") &&
      attempt < 2
    ) {
      attemptCode = `${baseCode}_${attempt + 2}`;
      continue;
    }

    if (error.code === "23505") {
      return {
        error: `Jobdesk "${parsed.values.name}" sudah terdaftar di sistem.`,
      };
    }

    return { error: "Gagal menambahkan master jobdesk baru." };
  }

  return { error: "Gagal menambahkan master jobdesk baru." };
}

export async function updateJobdeskAction(
  jobdeskId: string,
  input: JobdeskInput
): Promise<ActionResult> {
  const parsed = sanitizeJobdeskPayload(input);
  if (parsed.error || !parsed.values) {
    return { error: parsed.error ?? "Data jobdesk tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase
    .from("jobdesks")
    .update(parsed.values)
    .eq("id", jobdeskId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: `Nama jobdesk "${parsed.values.name}" sudah dipakai posisi lain.`,
      };
    }
    return { error: "Gagal memperbarui data master jobdesk." };
  }

  // Ensure display text on employees remains synced even if trigger wasn't run
  await supabase
    .from("employees")
    .update({ jobdesk: parsed.values.name })
    .eq("jobdesk_id", jobdeskId);

  revalidatePath("/settings");
  revalidatePath("/analytics");
  revalidatePath("/");
  revalidatePath("/schedule/[id]", "page");
  return {};
}

export async function toggleJobdeskActiveAction(
  jobdeskId: string,
  nextActive: boolean
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase
    .from("jobdesks")
    .update({ is_active: nextActive })
    .eq("id", jobdeskId);

  if (error) {
    return { error: "Gagal mengubah status aktif jobdesk." };
  }

  revalidatePath("/settings");
  revalidatePath("/analytics");
  revalidatePath("/schedule/[id]", "page");
  return {};
}
