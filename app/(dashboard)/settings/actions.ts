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
  division_id: string;
  is_backup: boolean;
  default_shift: string | null;
  sort_order: number;
  pin_code?: string;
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
  const jobdesk = input.jobdesk.trim();
  const divisionId = input.division_id.trim();
  const sortOrder = Number.isFinite(input.sort_order)
    ? Math.max(1, Math.round(input.sort_order))
    : 1;

  if (!name || !jobdesk || !divisionId) {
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

  const { error } = await supabase.from("employees").insert({
    name,
    jobdesk,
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
  revalidatePath("/");
  return {};
}

export async function updateEmployeeAction(
  employeeId: string,
  input: EmployeeInput
): Promise<ActionResult> {
  const name = input.name.trim();
  const jobdesk = input.jobdesk.trim();
  const divisionId = input.division_id.trim();
  const sortOrder = Number.isFinite(input.sort_order)
    ? Math.max(1, Math.round(input.sort_order))
    : 1;

  if (!name || !jobdesk || !divisionId) {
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

  const { error } = await supabase
    .from("employees")
    .update({
      name,
      jobdesk,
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
