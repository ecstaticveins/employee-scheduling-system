import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  addDaysISO,
  getCurrentMonthWIB,
  getMonthDateRange,
  isValidMonthYYYYMM,
} from "@/lib/date-utils";
import type { DailyTaskInput } from "@/lib/analytics-engine";
import type {
  ScheduleEmployee,
  ScheduleEntryInput,
} from "@/lib/schedule-engine";
import { MonthlyAnalyticsDashboard } from "@/components/analytics/MonthlyAnalyticsDashboard";

function AnalyticsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-14 animate-pulse rounded-xl border border-border-subtle bg-card p-3" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-xl border border-border-subtle bg-card p-4"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-xl border border-border-subtle bg-card p-5" />
    </div>
  );
}

async function AnalyticsContent({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const resolvedParams = await searchParams;
  const supabase = await createClient();

  // Safe to read current time after createClient() calls await cookies() + await io()
  const rawMonth = resolvedParams.month?.trim() ?? "";
  const selectedMonth = isValidMonthYYYYMM(rawMonth)
    ? rawMonth
    : getCurrentMonthWIB();

  const { startDate, endDate } = getMonthDateRange(selectedMonth);
  const lookbackStartDate = addDaysISO(startDate, -14);

  const [
    divisionsRes,
    jobdesksRes,
    employeesRes,
    homeBranchRes,
    entriesRes,
    dailyTasksRes,
  ] = await Promise.all([
    supabase
      .from("divisions")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("jobdesks")
      .select(
        "id, name, employment_type, supervisor_role, can_cover_guide, baking_priority"
      ),
    supabase
      .from("employees")
      .select(
        "id, division_id, jobdesk_id, name, jobdesk, is_backup, default_shift, is_active, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("branches")
      .select("code")
      .eq("is_home_branch", true)
      .maybeSingle(),
    supabase
      .from("shift_entries")
      .select("employee_id, shift_date, shift_code, branch_code, is_auto_filled")
      .gte("shift_date", lookbackStartDate)
      .lte("shift_date", endDate),
    supabase
      .from("daily_tasks")
      .select("task_date, task_name, employee_id")
      .eq("task_name", "BAKING")
      .gte("task_date", startDate)
      .lte("task_date", endDate),
  ]);

  if (
    divisionsRes.error ||
    employeesRes.error ||
    entriesRes.error ||
    dailyTasksRes.error
  ) {
    return (
      <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-5 text-[13.5px] text-status-danger-text">
        Gagal memuat data analitik bulanan dari server. Silakan muat ulang
        halaman.
      </div>
    );
  }

  const divisions = divisionsRes.data ?? [];
  const divisionMap = new Map(divisions.map((d) => [d.id, d.name]));
  const jobdesks = jobdesksRes.data ?? [];
  const jobdeskById = new Map(jobdesks.map((j) => [j.id, j]));
  const jobdeskByName = new Map(
    jobdesks.map((j) => [j.name.trim().toUpperCase(), j])
  );

  const employees: ScheduleEmployee[] = (employeesRes.data ?? []).map((emp) => {
    const matchedJob =
      (emp.jobdesk_id ? jobdeskById.get(emp.jobdesk_id) : undefined) ??
      jobdeskByName.get(emp.jobdesk.trim().toUpperCase());

    return {
      id: emp.id,
      name: emp.name,
      jobdesk: matchedJob?.name ?? emp.jobdesk,
      jobdeskId: emp.jobdesk_id,
      divisionName: divisionMap.get(emp.division_id) ?? "",
      isBackup: emp.is_backup,
      isActive: emp.is_active,
      defaultShift: emp.default_shift,
      sortOrder: emp.sort_order,
      ...(matchedJob
        ? {
            supervisorRole:
              matchedJob.supervisor_role === "LEAD" ||
              matchedJob.supervisor_role === "SUPPORT"
                ? matchedJob.supervisor_role
                : null,
            employmentType: matchedJob.employment_type,
            canCoverGuide: matchedJob.can_cover_guide,
            bakingPriority: matchedJob.baking_priority,
          }
        : {}),
    };
  });

  const entries: ScheduleEntryInput[] = (entriesRes.data ?? []).map((row) => ({
    employeeId: row.employee_id,
    shiftDate: row.shift_date,
    shiftCode: row.shift_code,
    branchCode: row.branch_code,
    isAutoFilled: row.is_auto_filled,
  }));

  const dailyTasks: DailyTaskInput[] = (dailyTasksRes.data ?? []).map(
    (task) => ({
      taskDate: task.task_date,
      taskName: task.task_name,
      employeeId: task.employee_id,
    })
  );

  const homeBranchCode = homeBranchRes.data?.code ?? "TSM";

  return (
    <MonthlyAnalyticsDashboard
      selectedMonth={selectedMonth}
      divisions={divisions}
      employees={employees}
      entries={entries}
      dailyTasks={dailyTasks}
      homeBranchCode={homeBranchCode}
    />
  );
}

export default function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-ink">
          Analitik Bulanan
        </h1>
        <p className="mt-0.5 text-[13.5px] text-ink-secondary">
          Evaluasi keadilan distribusi shift, penugasan luar cabang, risiko
          kelelahan, dan rotasi BAKING kru XXI TSM Rungkut.
        </p>
      </div>

      <Suspense fallback={<AnalyticsSkeleton />}>
        <AnalyticsContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
