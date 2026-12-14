"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarCheck2,
  Coffee,
  Loader2,
  Scale,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  computeMonthlyAnalytics,
  type DailyTaskInput,
  type WorkloadFairnessStatus,
} from "@/lib/analytics-engine";
import { formatIndonesianMonthLabel } from "@/lib/date-utils";
import type {
  ScheduleEmployee,
  ScheduleEntryInput,
} from "@/lib/schedule-engine";

interface MonthlyAnalyticsDashboardProps {
  selectedMonth: string;
  divisions: { id: string; name: string; sort_order: number }[];
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  dailyTasks: DailyTaskInput[];
  homeBranchCode: string;
}

const ALL_DIVISIONS_KEY = "ALL";

function formatHoursID(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(".", ",");
}

function getFairnessBadgeMeta(status: WorkloadFairnessStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "SEIMBANG":
      return {
        label: "Seimbang",
        className:
          "border-status-success-border bg-status-success-bg text-status-success-text",
      };
    case "TERLALU_BANYAK_HP":
      return {
        label: "Terlalu Banyak HP",
        className:
          "border-status-amber-text/20 bg-status-amber-bg text-status-amber-text",
      };
    case "MINIM_HP":
      return {
        label: "Minim HP",
        className: "border-brand/25 bg-brand-soft text-brand",
      };
    default:
      return {
        label: "Belum Ada Data",
        className: "border-border-subtle bg-sunken text-ink-muted",
      };
  }
}

export function MonthlyAnalyticsDashboard({
  selectedMonth,
  divisions,
  employees,
  entries,
  dailyTasks,
  homeBranchCode,
}: MonthlyAnalyticsDashboardProps) {
  const router = useRouter();
  const [selectedDivision, setSelectedDivision] =
    useState<string>(ALL_DIVISIONS_KEY);
  const [isNavigating, startTransition] = useTransition();

  const sortedDivisionNames = useMemo(
    () =>
      [...divisions]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((d) => d.name),
    [divisions]
  );

  const scopedEmployees = useMemo(() => {
    if (selectedDivision === ALL_DIVISIONS_KEY) return employees;
    return employees.filter(
      (emp) =>
        emp.divisionName.trim().toUpperCase() ===
        selectedDivision.trim().toUpperCase()
    );
  }, [employees, selectedDivision]);

  const report = useMemo(
    () =>
      computeMonthlyAnalytics({
        month: selectedMonth,
        employees: scopedEmployees,
        entries,
        dailyTasks,
        homeBranchCode,
      }),
    [selectedMonth, scopedEmployees, entries, dailyTasks, homeBranchCode]
  );

  // Full-month Cafe baking rotation (always reflects Cafe crew even when filtering another division)
  const fullCafeReport = useMemo(() => {
    if (
      selectedDivision === ALL_DIVISIONS_KEY ||
      selectedDivision.toUpperCase() === "CAFE"
    ) {
      return report;
    }
    return computeMonthlyAnalytics({
      month: selectedMonth,
      employees: employees.filter(
        (e) => e.divisionName.trim().toUpperCase() === "CAFE"
      ),
      entries,
      dailyTasks,
      homeBranchCode,
    });
  }, [
    selectedDivision,
    report,
    selectedMonth,
    employees,
    entries,
    dailyTasks,
    homeBranchCode,
  ]);

  function handleMonthChange(nextMonth: string) {
    if (!nextMonth || nextMonth === selectedMonth) return;
    startTransition(() => {
      router.push(`/analytics?month=${encodeURIComponent(nextMonth)}`);
    });
  }

  const { summary } = report;
  const hasAnyShiftData =
    summary.totalWorkingDays + summary.totalOffDays > 0;
  const monthLabel = formatIndonesianMonthLabel(selectedMonth);

  return (
    <div className="min-w-0 space-y-5">
      {/* Filter Bar: Bulan & Divisi */}
      <div
        className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor="analytics-month-picker"
            className="text-[12.5px] font-semibold text-ink-secondary"
          >
            Periode Bulan:
          </label>
          <div className="flex items-center gap-2">
            <input
              id="analytics-month-picker"
              type="month"
              value={selectedMonth}
              disabled={isNavigating}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="h-9 rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13px] font-medium text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
            />
            {isNavigating && (
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
            )}
          </div>
          <span className="hidden text-[12.5px] font-medium text-ink-muted sm:inline">
            ({monthLabel})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDivision(ALL_DIVISIONS_KEY)}
            className={`h-8 rounded-lg px-3 text-[12px] transition-colors ${
              selectedDivision === ALL_DIVISIONS_KEY
                ? "bg-brand-soft font-semibold text-brand"
                : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
            }`}
          >
            Semua Divisi
          </button>
          {sortedDivisionNames.map((divName) => {
            const isActive = selectedDivision === divName;
            return (
              <button
                key={divName}
                type="button"
                onClick={() => setSelectedDivision(divName)}
                className={`h-8 rounded-lg px-2.5 text-[12px] transition-colors ${
                  isActive
                    ? "bg-brand-soft font-semibold text-brand"
                    : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
                }`}
              >
                {divName}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Kartu KPI Ringkas */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* KPI 1: Total Hari Kerja & Estimasi Jam */}
        <div
          className="rounded-xl border border-border-subtle bg-card p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Hari Kerja &amp; Jam
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <CalendarCheck2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono text-[24px] font-bold tracking-tight text-ink tabular-nums">
              {formatHoursID(summary.totalEstimatedHours)}j
            </span>
            <span className="font-mono text-[12px] font-semibold text-ink-secondary tabular-nums">
              ({summary.totalWorkingDays} hari)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-sunken">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${summary.attendanceRatePercent}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-[11.5px] text-ink-secondary tabular-nums">
            {summary.attendanceRatePercent}% hadir · ~
            {formatHoursID(summary.averageEstimatedHours)}j/kru
          </p>
        </div>

        {/* KPI 2: Skor Fairness Beban Kerja */}
        <div
          className="rounded-xl border border-border-subtle bg-card p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Skor Fairness Tim
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                !hasAnyShiftData
                  ? "bg-sunken text-ink-muted"
                  : summary.averageFairnessScore >= 80
                    ? "bg-status-success-bg text-status-success-text"
                    : "bg-status-amber-bg text-status-amber-text"
              }`}
            >
              <Scale className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className={`font-mono text-[24px] font-bold tracking-tight tabular-nums ${
                !hasAnyShiftData
                  ? "text-ink-muted"
                  : summary.averageFairnessScore >= 80
                    ? "text-status-success-text"
                    : "text-status-amber-text"
              }`}
            >
              {hasAnyShiftData ? summary.averageFairnessScore : "—"}
            </span>
            <span className="font-mono text-[12px] font-medium text-ink-muted tabular-nums">
              / 100
            </span>
          </div>
          <p className="mt-3 font-mono text-[11.5px] text-ink-secondary tabular-nums">
            {hasAnyShiftData
              ? `${summary.balancedFairnessCount}/${summary.scheduledCrewCount} seimbang · ${summary.fairnessImbalanceCount} selisih HP`
              : "Menunggu data shift bulan ini"}
          </p>
        </div>

        {/* KPI 3: Penugasan Luar Cabang */}
        <div
          className="rounded-xl border border-border-subtle bg-card p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Penugasan Luar Cabang
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-shift-bko-bg text-shift-bko-text">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-[24px] font-bold tracking-tight text-ink tabular-nums">
              {summary.totalBkoDays}
            </span>
            <span className="text-[12.5px] font-medium text-ink-secondary">
              shift luar {homeBranchCode}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {summary.bkoBreakdown.length > 0 ? (
              summary.bkoBreakdown.map((item) => (
                <span
                  key={item.branchCode}
                  className="inline-flex items-center gap-1 rounded-md bg-shift-bko-bg px-2 py-0.5 font-mono text-[11px] font-bold text-shift-bko-text tabular-nums"
                >
                  {item.branchCode}: {item.count}
                </span>
              ))
            ) : (
              <span className="text-[11.5px] text-ink-muted">
                Tidak ada penugasan cabang luar
              </span>
            )}
          </div>
        </div>

        {/* KPI 4: Total Peringatan Kelelahan */}
        <div
          className="rounded-xl border border-border-subtle bg-card p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Peringatan Kelelahan
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                summary.totalFatigueAlerts > 0
                  ? "bg-status-danger-bg text-status-danger-text"
                  : summary.totalStreakAttentionEvents > 0
                    ? "bg-status-warn-bg text-status-warn-text"
                    : "bg-status-success-bg text-status-success-text"
              }`}
            >
              {summary.totalFatigueAlerts > 0 ||
              summary.totalStreakAttentionEvents > 0 ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-[24px] font-bold tracking-tight tabular-nums ${
                summary.totalFatigueAlerts > 0
                  ? "text-status-danger-text"
                  : summary.totalStreakAttentionEvents > 0
                    ? "text-status-warn-text"
                    : "text-status-success-text"
              }`}
            >
              {summary.totalFatigueAlerts}
            </span>
            <span className="text-[12.5px] font-medium text-ink-secondary">
              {summary.totalFatigueAlerts > 0
                ? "rawan lelah"
                : summary.totalStreakAttentionEvents > 0
                  ? "rawan · waspada 7 hari"
                  : "aman"}
            </span>
          </div>
          <p className="mt-3 font-mono text-[11.5px] text-ink-secondary tabular-nums">
            {summary.totalClopeningAlerts} clopening ·{" "}
            {summary.totalStreakAlerts} streak ≥8h
            {summary.totalStreakAttentionEvents > 0
              ? ` · ${summary.totalStreakAttentionEvents} streak 7h`
              : ""}
          </p>
        </div>

        {/* KPI 4: Weekend Off Terendah */}
        <div
          className="rounded-xl border border-border-subtle bg-card p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Weekend Off Terendah
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-status-amber-bg text-status-amber-text">
              <Sun className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-[24px] font-bold tracking-tight text-ink tabular-nums">
              {summary.lowestWeekendOffCount}x
            </span>
            <span className="font-mono text-[11.5px] text-ink-muted tabular-nums">
              (rata-rata {summary.teamAverageWeekendOff}x)
            </span>
          </div>
          <p className="mt-3 truncate text-[12px] font-medium text-ink-secondary">
            {summary.lowestWeekendOffEmployees.length === 0
              ? "Belum ada data kru"
              : !hasAnyShiftData
                ? "Belum ada shift tercatat bulan ini"
                : summary.lowestWeekendOffEmployees.length > 3
                  ? `${summary.lowestWeekendOffEmployees
                      .slice(0, 3)
                      .map((e) => e.name)
                      .join(", ")} +${
                      summary.lowestWeekendOffEmployees.length - 3
                    } lainnya`
                  : summary.lowestWeekendOffEmployees
                      .map((e) => e.name)
                      .join(", ")}
          </p>
        </div>
      </div>

      {/* Empty Notice if month has no scheduled shifts yet */}
      {!hasAnyShiftData && (
        <div className="flex items-center gap-2.5 rounded-xl border border-status-warn-text/20 bg-status-warn-bg px-4 py-3 text-[13px] font-medium text-status-warn-text">
          <Activity className="h-4 w-4 shrink-0" />
          <span>
            Belum ada entri shift tersimpan untuk bulan{" "}
            <strong>{monthLabel}</strong>. Buat dan isi jadwal mingguan pada
            halaman Jadwal Mingguan untuk melihat analitik aktual.
          </span>
        </div>
      )}

      {/* Tabel Matriks Keadilan & Beban Kerja Kru */}
      <div
        className="overflow-hidden rounded-xl border border-border-subtle bg-card"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
          <div>
            <h2 className="text-[15px] font-bold text-ink">
              Matriks Keadilan Shift &amp; Beban Kerja Kru
            </h2>
            <p className="text-[12px] text-ink-secondary">
              Distribusi shift, estimasi jam kerja (Reguler 8j · HP/HP/S 5,5j ·
              FULL 12j), skor Fairness per divisi, libur akhir pekan, serta
              clopening &amp; streak lintas bulan.
            </p>
          </div>
          <span className="inline-flex items-center rounded-md bg-sunken px-2.5 py-1 font-mono text-[11.5px] font-semibold text-ink-secondary tabular-nums">
            {report.employees.length} kru aktif
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border-subtle bg-sunken text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                <th className="sticky left-0 z-10 min-w-[146px] border-r border-border-subtle bg-sunken px-3 py-2.5 sm:min-w-[190px] sm:px-3.5">
                  Karyawan / Divisi
                </th>
                <th className="px-3 py-2.5 text-right">Masuk</th>
                <th className="px-3 py-2.5 text-right">Est. Jam</th>
                <th className="px-3 py-2.5 text-right">OFF</th>
                <th className="px-3 py-2.5 text-right">Pagi</th>
                <th className="px-3 py-2.5 text-right">Mid/HP</th>
                <th className="px-3 py-2.5 text-right">Closing (S)</th>
                <th className="px-3 py-2.5 text-right">Luar Cabang</th>
                <th className="px-3 py-2.5 text-left">Fairness (Divisi)</th>
                <th className="px-3 py-2.5 text-right">Weekend Off</th>
                <th className="px-3 py-2.5 text-right">Clopening</th>
                <th className="px-3 py-2.5 text-right">Max Streak</th>
              </tr>
            </thead>
            <tbody>
              {report.employees.map((emp) => {
                const hasClopeningAlert = emp.clopeningCount > 0;
                const hasHighStreakAlert = emp.maxWorkStreak >= 8;
                const hasStreakAttention = emp.maxWorkStreak === 7;
                const isLowWeekendOff =
                  hasAnyShiftData && emp.weekendFairnessStatus === "BELOW_AVG";
                const fairnessMeta = getFairnessBadgeMeta(
                  emp.workloadFairnessStatus
                );

                return (
                  <tr
                    key={emp.employeeId}
                    className="border-b border-border-subtle last:border-b-0 hover:bg-canvas/60"
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-border-subtle bg-card px-3.5 py-2.5 font-normal"
                    >
                      <div className="text-[13px] font-semibold text-ink">
                        {emp.name}
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        {emp.divisionName} · {emp.jobdesk}
                      </div>
                    </th>

                    <td className="px-3 py-2.5 text-right font-mono text-[13px] font-bold text-ink tabular-nums">
                      {emp.totalMasuk}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="text-[13px] font-bold text-ink">
                        {formatHoursID(emp.estimatedHours)}j
                      </div>
                      {emp.totalMasuk > 0 && (
                        <div className="text-[10.5px] text-ink-muted">
                          {emp.isFixedFullRole
                            ? "FULL 12j"
                            : `HP: ${emp.shortShiftCount}x${
                                emp.hoursDiffFromDivisionAvg !== 0
                                  ? ` (${emp.hoursDiffFromDivisionAvg > 0 ? "+" : ""}${formatHoursID(
                                      emp.hoursDiffFromDivisionAvg
                                    )}j)`
                                  : ""
                              }`}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[13px] font-semibold text-status-danger-text tabular-nums">
                      {emp.totalOff}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] text-ink-secondary tabular-nums">
                      <span className="inline-block rounded border border-shift-p-border bg-shift-p-bg px-1.5 py-0.5 font-semibold text-shift-p-text">
                        {emp.pagiCount}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] text-ink-secondary tabular-nums">
                      <span className="inline-block rounded border border-shift-m-border bg-shift-m-bg px-1.5 py-0.5 font-semibold text-shift-m-text">
                        {emp.midHpCount}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] text-ink-secondary tabular-nums">
                      <span className="inline-block rounded border border-shift-s-border bg-shift-s-bg px-1.5 py-0.5 font-semibold text-shift-s-text">
                        {emp.closingCount}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] tabular-nums">
                      {emp.bkoCount > 0 ? (
                        <span className="inline-block rounded bg-shift-bko-bg px-1.5 py-0.5 font-bold text-shift-bko-text">
                          {emp.bkoCount}
                        </span>
                      ) : (
                        <span className="text-ink-muted">0</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-left">
                      <div className="flex items-center gap-1.5">
                        {emp.totalMasuk > 0 && (
                          <span className="font-mono text-[12px] font-bold text-ink tabular-nums">
                            {emp.fairnessScore}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${fairnessMeta.className}`}
                        >
                          {fairnessMeta.label}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] tabular-nums">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <span
                          className={
                            isLowWeekendOff
                              ? "rounded bg-status-warn-bg px-1.5 py-0.5 font-bold text-status-warn-text"
                              : "font-semibold text-ink"
                          }
                        >
                          {emp.weekendOffCount}
                        </span>
                        {hasAnyShiftData && (
                          <span
                            className={`text-[10.5px] ${
                              emp.weekendOffDiff < 0
                                ? "text-status-danger-text"
                                : emp.weekendOffDiff > 0
                                  ? "text-status-success-text"
                                  : "text-ink-muted"
                            }`}
                          >
                            ({emp.weekendOffDiff > 0 ? "+" : ""}
                            {emp.weekendOffDiff})
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] tabular-nums">
                      {hasClopeningAlert ? (
                        <span className="inline-flex items-center rounded-md bg-status-danger-bg px-2 py-0.5 font-bold text-status-danger-text">
                          {emp.clopeningCount}x
                        </span>
                      ) : (
                        <span className="text-ink-muted">0</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono text-[12.5px] tabular-nums">
                      {hasHighStreakAlert ? (
                        <span
                          title="Rawan Lelah: bekerja ≥ 8 hari berturut-turut tanpa OFF"
                          className="inline-flex items-center rounded-md bg-status-danger-bg px-2 py-0.5 font-bold text-status-danger-text"
                        >
                          {emp.maxWorkStreak} hari
                        </span>
                      ) : hasStreakAttention ? (
                        <span
                          title="Perlu Perhatian: bekerja 7 hari berturut-turut tanpa OFF"
                          className="inline-flex items-center rounded-md bg-status-warn-bg px-2 py-0.5 font-bold text-status-warn-text"
                        >
                          {emp.maxWorkStreak} hari
                        </span>
                      ) : (
                        <span className="text-ink-secondary">
                          {emp.maxWorkStreak} hari
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Panel Rotasi PIC BAKING (Khusus Divisi Cafe) */}
      <div
        className="rounded-xl border border-border-subtle bg-card p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-status-amber-bg text-status-amber-text">
              <Coffee className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-ink">
                Rotasi Tugas PIC BAKING (Divisi Cafe)
              </h2>
              <p className="text-[12px] text-ink-secondary">
                Frekuensi penugasan harian BAKING selama bulan {monthLabel}{" "}
                untuk memastikan pembagian tugas merata.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-md bg-status-amber-bg px-2.5 py-1 font-mono text-[11.5px] font-semibold text-status-amber-text tabular-nums">
            Total {fullCafeReport.totalBakingAssigned} hari terisi
          </span>
        </div>

        {fullCafeReport.bakingRotation.length === 0 ? (
          <p className="text-[13px] text-ink-muted">
            Tidak ada kru aktif di divisi CAFE.
          </p>
        ) : (
          <div className="space-y-2.5">
            {fullCafeReport.bakingRotation.map((item) => {
              const barWidth =
                fullCafeReport.maxBakingCount > 0
                  ? Math.round(
                      (item.count / fullCafeReport.maxBakingCount) * 100
                    )
                  : 0;

              return (
                <div
                  key={item.employeeId}
                  className="grid grid-cols-[108px_1fr_44px] items-center gap-3 sm:grid-cols-[180px_1fr_60px]"
                >
                  <div className="truncate">
                    <span className="text-[13px] font-semibold text-ink">
                      {item.name}
                    </span>
                    <span className="ml-1.5 hidden text-[11px] text-ink-muted sm:inline">
                      ({item.jobdesk})
                    </span>
                  </div>

                  <div className="h-3 w-full overflow-hidden rounded-full bg-sunken">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{
                        width: `${item.count > 0 ? Math.max(barWidth, 6) : 0}%`,
                      }}
                    />
                  </div>

                  <div className="text-right font-mono text-[12.5px] font-bold text-ink tabular-nums">
                    {item.count}x
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
