import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  CalendarClock,
  Coffee,
  Inbox,
  Sun,
  UserX,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatIndonesianDate,
  getIndonesianDayName,
  getTodayWIBISO,
} from "@/lib/date-utils";
import {
  calculateDailyHeadcount,
  type ScheduleEmployee,
  type ScheduleEntryInput,
} from "@/lib/schedule-engine";
import { StatusBadge } from "@/components/schedule/StatusBadge";
import { ShiftBadge } from "@/components/schedule/ShiftBadge";
import { CreateScheduleButton } from "@/components/schedule/CreateScheduleModal";

interface OperationalCrewItem {
  employeeId: string;
  name: string;
  jobdesk: string;
  divisionName: string;
  shiftCode: string;
  branchCode: string;
}

function normalizeCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

export async function TodayOperationalSummary() {
  const supabase = await createClient();
  // Safe after dynamic cookie boundary inside Suspense
  const todayWIB = getTodayWIBISO();
  const todayDayName = getIndonesianDayName(todayWIB);
  const todayFormatted = formatIndonesianDate(todayWIB);

  const [homeBranchRes, todayScheduleRes] = await Promise.all([
    supabase
      .from("branches")
      .select("code")
      .eq("is_home_branch", true)
      .maybeSingle(),
    supabase
      .from("schedules")
      .select("id, start_date, end_date, status")
      .lte("start_date", todayWIB)
      .gte("end_date", todayWIB)
      .maybeSingle(),
  ]);

  if (todayScheduleRes.error) {
    return null;
  }

  const homeBranchCode = homeBranchRes.data?.code ?? "TSM";
  const todaySchedule = todayScheduleRes.data;

  if (!todaySchedule) {
    return (
      <section
        className="rounded-xl border border-border-subtle bg-card p-4 sm:p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <CalendarClock className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md bg-brand-soft px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-brand uppercase">
                  Hari Ini · WIB
                </span>
                <span className="font-mono text-[12px] font-semibold text-ink-secondary tabular-nums">
                  {todayDayName}, {todayFormatted}
                </span>
              </div>
              <h2 className="mt-1 text-[15px] font-bold text-ink">
                Belum Ada Jadwal Aktif untuk Hari Ini
              </h2>
              <p className="mt-0.5 text-[12.5px] text-ink-secondary">
                Buat periode jadwal minggu ini agar ringkasan kru masuk, OFF,
                luar cabang, dan petugas BAKING hari ini langsung tampil di sini.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <CreateScheduleButton label="Buat Jadwal Minggu Ini" />
          </div>
        </div>
      </section>
    );
  }

  const [divisionsRes, employeesRes, entriesRes, bakingTaskRes, pendingReqRes] =
    await Promise.all([
      supabase
        .from("divisions")
        .select("id, name, sort_order")
        .order("sort_order", { ascending: true }),
      supabase
        .from("employees")
        .select(
          "id, division_id, name, jobdesk, is_backup, default_shift, is_active, sort_order"
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("shift_entries")
        .select("employee_id, shift_date, shift_code, branch_code, is_auto_filled")
        .eq("schedule_id", todaySchedule.id)
        .eq("shift_date", todayWIB),
      supabase
        .from("daily_tasks")
        .select("employee_id")
        .eq("schedule_id", todaySchedule.id)
        .eq("task_date", todayWIB)
        .eq("task_name", "BAKING")
        .maybeSingle(),
      supabase
        .from("shift_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "PENDING")
        .gte("target_date", todaySchedule.start_date)
        .lte("target_date", todaySchedule.end_date),
    ]);

  if (divisionsRes.error || employeesRes.error || entriesRes.error) {
    return null;
  }

  const divisions = divisionsRes.data ?? [];
  const divisionById = new Map(divisions.map((d) => [d.id, d]));

  const sortedEmployees = [...(employeesRes.data ?? [])].sort((a, b) => {
    const divOrderA = divisionById.get(a.division_id)?.sort_order ?? 99;
    const divOrderB = divisionById.get(b.division_id)?.sort_order ?? 99;
    if (divOrderA !== divOrderB) return divOrderA - divOrderB;
    return a.sort_order - b.sort_order;
  });

  const engineEmployees: ScheduleEmployee[] = sortedEmployees.map((emp) => ({
    id: emp.id,
    name: emp.name,
    jobdesk: emp.jobdesk,
    divisionName: divisionById.get(emp.division_id)?.name ?? "",
    isBackup: emp.is_backup,
    isActive: emp.is_active,
    defaultShift: emp.default_shift,
    sortOrder: emp.sort_order,
  }));

  const engineEntries: ScheduleEntryInput[] = (entriesRes.data ?? []).map(
    (row) => ({
      employeeId: row.employee_id,
      shiftDate: row.shift_date,
      shiftCode: row.shift_code,
      branchCode: row.branch_code,
      isAutoFilled: row.is_auto_filled,
    })
  );

  const [todayHeadcount] = calculateDailyHeadcount({
    dates: [todayWIB],
    employees: engineEmployees,
    entries: engineEntries,
    homeBranchCode,
  });

  const entryByEmployeeId = new Map(
    (entriesRes.data ?? []).map((row) => [row.employee_id, row])
  );
  const employeeById = new Map(sortedEmployees.map((emp) => [emp.id, emp]));

  const pagiCrew: OperationalCrewItem[] = [];
  const midCrew: OperationalCrewItem[] = [];
  const closingCrew: OperationalCrewItem[] = [];
  const dutyFullCrew: OperationalCrewItem[] = [];
  const offCrew: OperationalCrewItem[] = [];
  const bkoCrew: OperationalCrewItem[] = [];

  for (const emp of sortedEmployees) {
    const entry = entryByEmployeeId.get(emp.id);
    const code = normalizeCode(entry?.shift_code);
    if (!code || code === "X") continue;

    const branchCode = (entry?.branch_code ?? homeBranchCode).trim();
    const item: OperationalCrewItem = {
      employeeId: emp.id,
      name: emp.name,
      jobdesk: emp.jobdesk,
      divisionName: divisionById.get(emp.division_id)?.name ?? "",
      shiftCode: entry?.shift_code.trim() ?? code,
      branchCode,
    };

    if (code === "OFF") {
      if (!emp.is_backup) {
        offCrew.push(item);
      }
      continue;
    }

    if (normalizeCode(branchCode) !== normalizeCode(homeBranchCode)) {
      bkoCrew.push(item);
    }

    if (code === "P" || code === "P (GUIDE)") {
      pagiCrew.push(item);
    } else if (code === "M" || code === "HP") {
      midCrew.push(item);
    } else if (code === "S" || code === "HP/S") {
      closingCrew.push(item);
    } else {
      dutyFullCrew.push(item);
    }
  }

  const bakingEmployeeId = bakingTaskRes.data?.employee_id ?? null;
  const bakingEmployee = bakingEmployeeId
    ? employeeById.get(bakingEmployeeId)
    : undefined;
  const pendingRequestsCount = pendingReqRes.count ?? 0;
  const hasAnyEntriesToday =
    todayHeadcount.totalMasuk > 0 || todayHeadcount.totalOff > 0;

  const shiftGroups: {
    key: string;
    title: string;
    items: OperationalCrewItem[];
  }[] = [
    { key: "pagi", title: "Pagi (P / P Guide)", items: pagiCrew },
    { key: "mid", title: "Mid & HP (M / HP)", items: midCrew },
    { key: "closing", title: "Closing (S / HP/S)", items: closingCrew },
    { key: "duty", title: "Duty & Full (MOD / FULL)", items: dutyFullCrew },
  ];

  return (
    <section
      className="rounded-xl border border-border-subtle bg-card p-4 sm:p-5"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-brand uppercase">
              <Sun className="h-3 w-3" />
              <span>Operasional Hari Ini (WIB)</span>
            </span>
            <StatusBadge status={todaySchedule.status} />
            {pendingRequestsCount > 0 && (
              <Link
                href={`/schedule/${todaySchedule.id}`}
                className="inline-flex items-center gap-1 rounded-md border border-status-amber-text/20 bg-status-amber-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-amber-text hover:opacity-90"
              >
                <Inbox className="h-3 w-3" />
                <span>{pendingRequestsCount} Pengajuan Pending</span>
              </Link>
            )}
          </div>
          <h2 className="mt-1.5 text-[17px] font-bold tracking-tight text-ink sm:text-[18px]">
            {todayDayName}, {todayFormatted}
          </h2>
        </div>

        <Link
          href={`/schedule/${todaySchedule.id}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-hover"
        >
          <span>Buka Jadwal Minggu Ini</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 4 Mini Summary Cards */}
      <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
            <span>Masuk {homeBranchCode}</span>
            <CalendarCheck2 className="h-3.5 w-3.5 text-status-success-text" />
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-[20px] font-bold text-ink">
              {todayHeadcount.physicalHomeCount}
            </span>
            <span className="text-[11px] text-ink-secondary">
              fisik ({todayHeadcount.totalMasuk} total)
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
            <span>PIC BAKING</span>
            <Coffee className="h-3.5 w-3.5 text-status-amber-text" />
          </div>
          <div className="mt-1 truncate text-[15px] font-bold text-ink">
            {bakingEmployee ? (
              bakingEmployee.name
            ) : (
              <span className="text-[12.5px] font-semibold text-status-amber-text">
                Belum dipilih
              </span>
            )}
          </div>
          {bakingEmployee && (
            <div className="truncate text-[11px] text-ink-muted">
              {bakingEmployee.jobdesk} · CAFE
            </div>
          )}
        </div>

        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
            <span>Libur (OFF)</span>
            <UserX className="h-3.5 w-3.5 text-status-danger-text" />
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-[20px] font-bold text-status-danger-text">
              {todayHeadcount.totalOff}
            </span>
            <span className="truncate text-[11px] text-ink-secondary">
              {offCrew.length > 0
                ? offCrew.map((c) => c.name).join(", ")
                : "Tidak ada OFF"}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
            <span>Luar Cabang</span>
            <Building2 className="h-3.5 w-3.5 text-shift-bko-text" />
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
            <span
              className={`text-[20px] font-bold ${
                todayHeadcount.bkoCount > 0
                  ? "text-shift-bko-text"
                  : "text-ink-muted"
              }`}
            >
              {todayHeadcount.bkoCount}
            </span>
            <span className="truncate text-[11px] text-ink-secondary">
              {bkoCrew.length > 0
                ? bkoCrew.map((c) => `${c.name} (${c.branchCode})`).join(", ")
                : `Semua di ${homeBranchCode}`}
            </span>
          </div>
        </div>
      </div>

      {/* Shift Breakdown Grid */}
      {!hasAnyEntriesToday ? (
        <div className="mt-3 rounded-lg border border-dashed border-border-strong bg-sunken/60 px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
          Shift untuk hari ini belum diisi pada jadwal minggu berjalan. Klik{" "}
          <strong className="text-ink">Buka Jadwal Minggu Ini</strong> untuk
          mengisi manual atau menjalankan Auto-Fill.
        </div>
      ) : (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {shiftGroups.map((group) => (
            <div
              key={group.key}
              className="rounded-lg border border-border-subtle bg-card px-3 py-2.5"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-ink-secondary">
                  {group.title}
                </span>
                <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-ink tabular-nums">
                  {group.items.length}
                </span>
              </div>

              {group.items.length === 0 ? (
                <p className="text-[11.5px] text-ink-muted">Tidak ada kru</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <li
                      key={item.employeeId}
                      className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-canvas/80 px-1.5 py-1 text-[11.5px]"
                    >
                      <ShiftBadge
                        shiftCode={item.shiftCode}
                        branchCode={item.branchCode}
                        homeBranchCode={homeBranchCode}
                      />
                      <span className="font-semibold text-ink">
                        {item.name}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
