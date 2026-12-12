import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarRange } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { addDaysISO } from "@/lib/date-utils";
import { ScheduleDetailHeader } from "@/components/schedule/ScheduleDetailHeader";
import { ScheduleMatrix } from "@/components/schedule/ScheduleMatrix";
import { ShiftRequestsPanel } from "@/components/schedule/ShiftRequestsPanel";

function ScheduleDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
      <div className="h-96 animate-pulse rounded-xl border border-border-subtle bg-card p-6" />
    </div>
  );
}

async function ScheduleDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const scheduleRes = await supabase
    .from("schedules")
    .select("id, start_date, end_date, status, notes, created_by, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (scheduleRes.error || !scheduleRes.data) {
    return (
      <div
        className="rounded-xl border border-border-subtle bg-card p-8 text-center"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-shift-off-bg text-shift-off-text">
          <CalendarRange className="h-5 w-5" />
        </div>
        <h1 className="text-[18px] font-bold text-ink">
          Jadwal Tidak Ditemukan
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-secondary">
          Periode jadwal yang Anda cari tidak tersedia atau telah dihapus.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Jadwal</span>
        </Link>
      </div>
    );
  }

  const schedule = scheduleRes.data;
  const prevMondayDate = addDaysISO(schedule.start_date, -7);
  const prevSundayDate = addDaysISO(schedule.start_date, -1);

  const [
    divisionsRes,
    employeesRes,
    branchesRes,
    entriesRes,
    dailyTasksRes,
    prevScheduleRes,
    shiftRequestsRes,
  ] = await Promise.all([
    supabase
      .from("divisions")
      .select("id, name, sort_order, created_at")
      .order("sort_order", { ascending: true }),
    supabase
      .from("employees")
      .select(
        "id, division_id, name, jobdesk, is_backup, default_shift, is_active, sort_order, created_at"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("branches")
      .select("code, name, is_home_branch, is_active, created_at")
      .eq("is_active", true)
      .order("is_home_branch", { ascending: false })
      .order("code", { ascending: true }),
    supabase
      .from("shift_entries")
      .select(
        "id, schedule_id, employee_id, shift_date, shift_code, branch_code, is_auto_filled, created_at, updated_at"
      )
      .eq("schedule_id", schedule.id),
    supabase
      .from("daily_tasks")
      .select("id, schedule_id, task_date, task_name, employee_id, created_at")
      .eq("schedule_id", schedule.id),
    supabase
      .from("schedules")
      .select("id")
      .eq("start_date", prevMondayDate)
      .maybeSingle(),
    supabase
      .from("shift_requests")
      .select(
        "id, employee_id, request_type, target_date, target_employee_id, reason, status, created_at, updated_at"
      )
      .eq("status", "PENDING")
      .gte("target_date", schedule.start_date)
      .lte("target_date", schedule.end_date)
      .order("created_at", { ascending: true }),
  ]);

  let previousSundayEntries: NonNullable<typeof entriesRes.data> = [];
  const hasPreviousSchedule = Boolean(prevScheduleRes.data);

  if (prevScheduleRes.data) {
    const prevSunRes = await supabase
      .from("shift_entries")
      .select(
        "id, schedule_id, employee_id, shift_date, shift_code, branch_code, is_auto_filled, created_at, updated_at"
      )
      .eq("schedule_id", prevScheduleRes.data.id)
      .eq("shift_date", prevSundayDate);

    previousSundayEntries = prevSunRes.data ?? [];
  }

  return (
    <div className="space-y-4">
      <ScheduleDetailHeader
        scheduleId={schedule.id}
        startDate={schedule.start_date}
        endDate={schedule.end_date}
        status={schedule.status}
      />

      <ShiftRequestsPanel
        initialStatus={schedule.status}
        employees={employeesRes.data ?? []}
        initialRequests={shiftRequestsRes.data ?? []}
      />

      <ScheduleMatrix
        schedule={schedule}
        divisions={divisionsRes.data ?? []}
        employees={employeesRes.data ?? []}
        branches={branchesRes.data ?? []}
        initialEntries={entriesRes.data ?? []}
        initialDailyTasks={dailyTasksRes.data ?? []}
        previousSundayEntries={previousSundayEntries}
        hasPreviousSchedule={hasPreviousSchedule}
      />
    </div>
  );
}

export default function ScheduleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <section>
      <Suspense fallback={<ScheduleDetailSkeleton />}>
        <ScheduleDetailContent params={params} />
      </Suspense>
    </section>
  );
}
