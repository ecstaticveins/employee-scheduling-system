"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addDaysISO, getWeekDatesISO, isMondayISO } from "@/lib/date-utils";
import type { TablesInsert } from "@/types/database.types";

export type ScheduleStatus = "DRAFT" | "REVIEW_AM" | "APPROVED";

const ALLOWED_STATUSES: ReadonlySet<ScheduleStatus> = new Set([
  "DRAFT",
  "REVIEW_AM",
  "APPROVED",
]);

interface ActionResult<T = void> {
  error?: string;
  data?: T;
}

async function getHomeBranchCode(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<string> {
  const { data } = await supabase
    .from("branches")
    .select("code")
    .eq("is_home_branch", true)
    .maybeSingle();

  return data?.code ?? "TSM";
}

function buildDefaultShiftEntries(params: {
  scheduleId: string;
  startDate: string;
  homeBranchCode: string;
  employees: { id: string; default_shift: string | null }[];
}): TablesInsert<"shift_entries">[] {
  const { scheduleId, startDate, homeBranchCode, employees } = params;
  const weekDates = getWeekDatesISO(startDate);
  const rows: TablesInsert<"shift_entries">[] = [];

  for (const employee of employees) {
    const defaultShift = employee.default_shift?.trim();
    if (!defaultShift) continue;

    for (const shiftDate of weekDates) {
      rows.push({
        schedule_id: scheduleId,
        employee_id: employee.id,
        shift_date: shiftDate,
        shift_code: defaultShift,
        branch_code: homeBranchCode,
        is_auto_filled: false,
      });
    }
  }

  return rows;
}

export async function createScheduleAction(
  startDate: string
): Promise<ActionResult> {
  const trimmedDate = startDate.trim();
  if (!trimmedDate) {
    return { error: "Pilih tanggal hari Senin untuk memulai periode jadwal." };
  }

  try {
    if (!isMondayISO(trimmedDate)) {
      return {
        error: "Tanggal mulai periode wajib jatuh pada hari Senin.",
      };
    }
  } catch {
    return { error: "Format tanggal tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const endDate = addDaysISO(trimmedDate, 6);

  const { data: createdSchedule, error: insertError } = await supabase
    .from("schedules")
    .insert({
      start_date: trimmedDate,
      end_date: endDate,
      status: "DRAFT",
      created_by: user.id,
    })
    .select("id")
    .single();

  if (insertError) {
    if (
      insertError.code === "23505" ||
      insertError.message.toLowerCase().includes("duplicate") ||
      insertError.message.toLowerCase().includes("unique")
    ) {
      return {
        error:
          "Jadwal untuk tanggal Senin tersebut sudah pernah dibuat. Silakan pilih minggu lain atau buka jadwal yang sudah ada.",
      };
    }
    return {
      error: "Gagal membuat periode jadwal baru. Silakan coba lagi.",
    };
  }

  const [homeBranchCode, employeesRes] = await Promise.all([
    getHomeBranchCode(supabase),
    supabase
      .from("employees")
      .select("id, default_shift")
      .eq("is_active", true),
  ]);

  if (employeesRes.error) {
    await supabase.from("schedules").delete().eq("id", createdSchedule.id);
    return {
      error: "Gagal memuat daftar karyawan aktif untuk mengisi jadwal awal.",
    };
  }

  const defaultEntries = buildDefaultShiftEntries({
    scheduleId: createdSchedule.id,
    startDate: trimmedDate,
    homeBranchCode,
    employees: employeesRes.data ?? [],
  });

  if (defaultEntries.length > 0) {
    const { error: entriesError } = await supabase
      .from("shift_entries")
      .insert(defaultEntries);

    if (entriesError) {
      await supabase.from("schedules").delete().eq("id", createdSchedule.id);
      return {
        error:
          "Gagal mengisi default shift awal (FULL / X). Pembuatan jadwal dibatalkan.",
      };
    }
  }

  revalidatePath("/");
  redirect(`/schedule/${createdSchedule.id}`);
}

export async function updateScheduleStatusAction(
  scheduleId: string,
  newStatus: ScheduleStatus
): Promise<ActionResult<{ status: ScheduleStatus }>> {
  if (!ALLOWED_STATUSES.has(newStatus)) {
    return { error: "Status jadwal tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase
    .from("schedules")
    .update({ status: newStatus })
    .eq("id", scheduleId);

  if (error) {
    return { error: "Gagal memperbarui status jadwal." };
  }

  revalidatePath("/");
  revalidatePath(`/schedule/${scheduleId}`);
  return { data: { status: newStatus } };
}

export async function resetScheduleAction(
  scheduleId: string
): Promise<ActionResult<{ restoredCount: number }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { data: schedule, error: scheduleError } = await supabase
    .from("schedules")
    .select("id, start_date")
    .eq("id", scheduleId)
    .maybeSingle();

  if (scheduleError || !schedule) {
    return { error: "Periode jadwal tidak ditemukan." };
  }

  const [deleteEntriesRes, deleteTasksRes] = await Promise.all([
    supabase.from("shift_entries").delete().eq("schedule_id", scheduleId),
    supabase.from("daily_tasks").delete().eq("schedule_id", scheduleId),
  ]);

  if (deleteEntriesRes.error || deleteTasksRes.error) {
    return {
      error: "Gagal menghapus entri jadwal saat melakukan reset.",
    };
  }

  const [homeBranchCode, employeesRes] = await Promise.all([
    getHomeBranchCode(supabase),
    supabase
      .from("employees")
      .select("id, default_shift")
      .eq("is_active", true),
  ]);

  if (employeesRes.error) {
    return {
      error: "Jadwal terhapus, tetapi gagal memuat karyawan aktif untuk default shift.",
    };
  }

  const defaultEntries = buildDefaultShiftEntries({
    scheduleId: schedule.id,
    startDate: schedule.start_date,
    homeBranchCode,
    employees: employeesRes.data ?? [],
  });

  if (defaultEntries.length > 0) {
    const { error: insertError } = await supabase
      .from("shift_entries")
      .insert(defaultEntries);

    if (insertError) {
      return {
        error: "Jadwal terhapus, tetapi gagal memulihkan shift default FULL / X.",
      };
    }
  }

  revalidatePath("/");
  revalidatePath(`/schedule/${scheduleId}`);
  return { data: { restoredCount: defaultEntries.length } };
}

export async function resolveShiftRequestAction(params: {
  requestId: string;
  status: "APPROVED" | "REJECTED";
}): Promise<ActionResult<{ status: "APPROVED" | "REJECTED" }>> {
  const { requestId, status } = params;

  if (status !== "APPROVED" && status !== "REJECTED") {
    return { error: "Status keputusan pengajuan tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi Anda telah berakhir. Silakan login kembali." };
  }

  const { error } = await supabase
    .from("shift_requests")
    .update({ status })
    .eq("id", requestId);

  if (error) {
    return { error: "Gagal menyimpan keputusan pengajuan kru." };
  }

  return { data: { status } };
}
