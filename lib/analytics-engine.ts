import {
  addDaysISO,
  getISODayOfWeek,
  getMonthCalendarDates,
  getMonthDateRange,
} from "./date-utils";
import type { ScheduleEmployee, ScheduleEntryInput } from "./schedule-engine";

export interface DailyTaskInput {
  taskDate: string; // 'YYYY-MM-DD'
  taskName: string;
  employeeId: string | null;
}

export type WeekendFairnessStatus = "BELOW_AVG" | "BALANCED" | "ABOVE_AVG";

export type FatigueStatus = "AMAN" | "PERLU_PERHATIAN" | "RAWAN_LELAH";

export type WorkloadFairnessStatus =
  | "BELUM_ADA_DATA"
  | "SEIMBANG"
  | "TERLALU_BANYAK_HP"
  | "MINIM_HP";

export interface ClopeningDetail {
  prevDate: string; // 'YYYY-MM-DD'
  prevShiftCode: string;
  date: string; // 'YYYY-MM-DD'
  shiftCode: string;
}

export interface WorkStreakDetail {
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
  days: number;
  severity: "PERLU_PERHATIAN" | "RAWAN_LELAH";
}

export interface WeekendOffDateItem {
  date: string; // 'YYYY-MM-DD'
  dayOfWeek: number; // 5 = Jumat, 6 = Sabtu, 7 = Minggu
}

export interface WeekendOffTakerItem {
  id: string;
  name: string;
  divisionName: string;
  totalWeekendOff: number;
  sundayOffCount: number;
  saturdayOffCount: number;
  fridayOffCount: number;
  dates: WeekendOffDateItem[];
}

export interface EmployeeMonthlyAnalytics {
  employeeId: string;
  name: string;
  jobdesk: string;
  divisionName: string;
  sortOrder: number;
  isFixedFullRole: boolean;
  isDailyWorker: boolean;
  totalMasuk: number;
  totalOff: number;
  pagiCount: number; // P + P (Guide)
  midHpCount: number; // M + HP
  closingCount: number; // S + HP/S
  shortShiftCount: number; // HP + HP/S (5.5h)
  shortShiftRatio: number;
  modCount: number;
  fullCount: number;
  bkoCount: number;
  bkoBranches: Record<string, number>;
  estimatedHours: number;
  divisionAvgHours: number;
  hoursDiffFromDivisionAvg: number;
  fairnessScore: number;
  workloadFairnessStatus: WorkloadFairnessStatus;
  weekendOffCount: number;
  sundayOffCount: number;
  weekendOffDates: WeekendOffDateItem[];
  weekendOffDiff: number;
  weekendFairnessStatus: WeekendFairnessStatus;
  clopeningCount: number;
  clopeningEvents: ClopeningDetail[];
  maxWorkStreak: number;
  streakAttentionEvents: number; // Stretches peaking at 7 days (Perlu Perhatian)
  streakAlertEvents: number; // Stretches reaching >= 8 days (Rawan Lelah)
  workStreakEvents: WorkStreakDetail[];
  fatigueStatus: FatigueStatus;
  hasFatigueAlert: boolean;
  bakingCount: number;
}

export interface BakingRotationItem {
  employeeId: string;
  name: string;
  jobdesk: string;
  count: number;
}

export interface BkoBranchBreakdownItem {
  branchCode: string;
  count: number;
}

export interface MonthlyAnalyticsSummary {
  totalWorkingDays: number;
  totalOffDays: number;
  attendanceRatePercent: number;
  totalEstimatedHours: number;
  averageEstimatedHours: number;
  averageFairnessScore: number;
  scheduledCrewCount: number;
  balancedFairnessCount: number;
  fairnessImbalanceCount: number;
  totalBkoDays: number;
  bkoBreakdown: BkoBranchBreakdownItem[];
  totalClopeningAlerts: number;
  totalStreakAttentionEvents: number;
  totalStreakAlerts: number;
  totalFatigueAlerts: number;
  teamAverageWeekendOff: number;
  lowestWeekendOffCount: number;
  lowestWeekendOffEmployees: { id: string; name: string; count: number }[];
  totalWeekendOffInstances: number;
  totalSundayOffInstances: number;
  weekendOffTakers: WeekendOffTakerItem[];
}

export interface MonthlyAnalyticsReport {
  month: string;
  employees: EmployeeMonthlyAnalytics[];
  summary: MonthlyAnalyticsSummary;
  bakingRotation: BakingRotationItem[];
  maxBakingCount: number;
  totalBakingAssigned: number;
}

const LOOKBACK_DAYS = 14;

function normalizeCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

function indexEntriesByEmployee(
  entries: ScheduleEntryInput[],
  minDate: string,
  maxDate: string
): Map<string, Map<string, ScheduleEntryInput>> {
  const map = new Map<string, Map<string, ScheduleEntryInput>>();
  for (const entry of entries) {
    if (entry.shiftDate < minDate || entry.shiftDate > maxDate) continue;
    let empMap = map.get(entry.employeeId);
    if (!empMap) {
      empMap = new Map();
      map.set(entry.employeeId, empMap);
    }
    empMap.set(entry.shiftDate, entry);
  }
  return map;
}

function isWorkingShiftCode(code: string): boolean {
  return code !== "" && code !== "OFF" && code !== "X";
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Estimated operational hours per shift code at XXI TSM Rungkut:
 * - HP & HP/S = 5.5 jam (Hari Pendek)
 * - FULL = 12 jam (Security full coverage)
 * - P, P (Guide), M, S, MOD, and working BKO entries = 8 jam
 */
export function getEstimatedShiftHours(shiftCode: string): number {
  const code = normalizeCode(shiftCode);
  if (!isWorkingShiftCode(code)) return 0;
  if (code === "HP" || code === "HP/S") return 5.5;
  if (code === "FULL") return 12;
  return 8;
}

/**
 * Pure computation of monthly shift distribution, weekend fairness,
 * fatigue/clopening alerts, and Cafe BAKING rotation for a calendar month (YYYY-MM).
 */
export function computeMonthlyAnalytics(params: {
  month: string;
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  dailyTasks?: DailyTaskInput[];
  homeBranchCode?: string;
}): MonthlyAnalyticsReport {
  const {
    month,
    employees,
    entries,
    dailyTasks = [],
    homeBranchCode = "TSM",
  } = params;

  const { startDate, endDate } = getMonthDateRange(month);
  const lookbackStartDate = addDaysISO(startDate, -LOOKBACK_DAYS);
  const lookbackDates = Array.from({ length: LOOKBACK_DAYS }, (_, i) =>
    addDaysISO(lookbackStartDate, i)
  );
  const calendarDates = getMonthCalendarDates(month);
  const normalizedHome = normalizeCode(homeBranchCode);

  // Analytics focuses on active non-backup regular crew
  const regularEmployees = employees.filter(
    (emp) => emp.isActive && !emp.isBackup
  );

  // Index monthly entries strictly [startDate..endDate] for counts/hours,
  // and extended entries [startDate - 14..endDate] for cross-month clopening/streak lookback.
  const entriesByEmployee = indexEntriesByEmployee(entries, startDate, endDate);
  const contextEntriesByEmployee = indexEntriesByEmployee(
    entries,
    lookbackStartDate,
    endDate
  );

  // Count BAKING assignments within the target month
  const bakingCounts = new Map<string, number>();
  for (const task of dailyTasks) {
    if (task.taskDate < startDate || task.taskDate > endDate) continue;
    if (normalizeCode(task.taskName) !== "BAKING" || !task.employeeId) continue;
    bakingCounts.set(
      task.employeeId,
      (bakingCounts.get(task.employeeId) ?? 0) + 1
    );
  }

  const globalBkoBranches = new Map<string, number>();

  const interimStats = regularEmployees.map((employee) => {
    const empDateMap =
      entriesByEmployee.get(employee.id) ?? new Map<string, ScheduleEntryInput>();
    const empContextDateMap =
      contextEntriesByEmployee.get(employee.id) ??
      new Map<string, ScheduleEntryInput>();

    let totalMasuk = 0;
    let totalOff = 0;
    let pagiCount = 0;
    let midHpCount = 0;
    let closingCount = 0;
    let shortShiftCount = 0;
    let modCount = 0;
    let fullCount = 0;
    let bkoCount = 0;
    let estimatedHours = 0;
    const bkoBranches: Record<string, number> = {};
    let weekendOffCount = 0;
    let sundayOffCount = 0;
    const weekendOffDates: WeekendOffDateItem[] = [];
    let clopeningCount = 0;
    const clopeningEvents: ClopeningDetail[] = [];

    // 1. Shift distribution, hours & weekend off
    for (const [date, entry] of empDateMap.entries()) {
      const code = normalizeCode(entry.shiftCode);
      if (!code || code === "X") continue;

      if (code === "OFF") {
        totalOff += 1;
        const isoDay = getISODayOfWeek(date);
        if (isoDay >= 5) {
          weekendOffCount += 1;
          weekendOffDates.push({ date, dayOfWeek: isoDay });
          if (isoDay === 7) {
            sundayOffCount += 1;
          }
        }
        continue;
      }

      totalMasuk += 1;
      estimatedHours += getEstimatedShiftHours(code);

      if (code === "HP" || code === "HP/S") {
        shortShiftCount += 1;
      }

      if (code === "P" || code === "P (GUIDE)") {
        pagiCount += 1;
      } else if (code === "M" || code === "HP") {
        midHpCount += 1;
      } else if (code === "S" || code === "HP/S") {
        closingCount += 1;
      } else if (code === "MOD") {
        modCount += 1;
      } else if (code === "FULL") {
        fullCount += 1;
      }

      const branchCode = normalizeCode(entry.branchCode || normalizedHome);
      if (branchCode !== normalizedHome) {
        bkoCount += 1;
        bkoBranches[branchCode] = (bkoBranches[branchCode] ?? 0) + 1;
        globalBkoBranches.set(
          branchCode,
          (globalBkoBranches.get(branchCode) ?? 0) + 1
        );
      }
    }

    weekendOffDates.sort((a, b) => a.date.localeCompare(b.date));

    // 2. Clopening detection across consecutive calendar days including cross-month (e.g. Nov 30 -> Dec 1)
    for (const date of calendarDates) {
      const prevDate = addDaysISO(date, -1);

      const prevRawCode = (
        empContextDateMap.get(prevDate)?.shiftCode ?? ""
      ).trim();
      const currRawCode = (empDateMap.get(date)?.shiftCode ?? "").trim();

      const prevCode = normalizeCode(prevRawCode);
      const currCode = normalizeCode(currRawCode);

      const isPrevClosing = prevCode === "S" || prevCode === "HP/S";
      const isCurrMorning =
        currCode === "P" || currCode === "HP" || currCode === "P (GUIDE)";

      if (isPrevClosing && isCurrMorning) {
        clopeningCount += 1;
        clopeningEvents.push({
          prevDate,
          prevShiftCode: prevRawCode || prevCode,
          date,
          shiftCode: currRawCode || currCode,
        });
      }
    }

    // 3. Consecutive work streak across calendar month + cross-month lookback:
    //    - <= 6 days: normal
    //    - 7 days peak: Perlu Perhatian (streakAttentionEvents)
    //    - >= 8 days: Rawan Lelah (streakAlertEvents)
    let currentStreak = 0;
    let currentStreakStartDate: string | null = null;
    let lastWorkingDate: string | null = null;
    for (const prevDate of lookbackDates) {
      const prevCode = normalizeCode(
        empContextDateMap.get(prevDate)?.shiftCode
      );
      if (isWorkingShiftCode(prevCode)) {
        if (currentStreak === 0) {
          currentStreakStartDate = prevDate;
        }
        currentStreak += 1;
        lastWorkingDate = prevDate;
      } else {
        currentStreak = 0;
        currentStreakStartDate = null;
        lastWorkingDate = null;
      }
    }

    let maxWorkStreak = 0;
    let streakAttentionEvents = 0;
    let streakAlertEvents = 0;
    const workStreakEvents: WorkStreakDetail[] = [];
    let hasWorkingDayInMonthStretch = false;
    let stretchPeak = currentStreak;

    const finalizeMonthStretch = () => {
      if (!hasWorkingDayInMonthStretch) return;
      if (stretchPeak >= 8) {
        streakAlertEvents += 1;
        if (currentStreakStartDate && lastWorkingDate) {
          workStreakEvents.push({
            startDate: currentStreakStartDate,
            endDate: lastWorkingDate,
            days: stretchPeak,
            severity: "RAWAN_LELAH",
          });
        }
      } else if (stretchPeak === 7) {
        streakAttentionEvents += 1;
        if (currentStreakStartDate && lastWorkingDate) {
          workStreakEvents.push({
            startDate: currentStreakStartDate,
            endDate: lastWorkingDate,
            days: stretchPeak,
            severity: "PERLU_PERHATIAN",
          });
        }
      }
    };

    for (const date of calendarDates) {
      const code = normalizeCode(empDateMap.get(date)?.shiftCode);
      if (isWorkingShiftCode(code)) {
        if (currentStreak === 0) {
          currentStreakStartDate = date;
        }
        currentStreak += 1;
        lastWorkingDate = date;
        hasWorkingDayInMonthStretch = true;
        stretchPeak = currentStreak;
        if (currentStreak > maxWorkStreak) {
          maxWorkStreak = currentStreak;
        }
      } else {
        finalizeMonthStretch();
        currentStreak = 0;
        currentStreakStartDate = null;
        lastWorkingDate = null;
        stretchPeak = 0;
        hasWorkingDayInMonthStretch = false;
      }
    }
    finalizeMonthStretch();

    const fatigueStatus: FatigueStatus =
      clopeningCount > 0 || maxWorkStreak >= 8
        ? "RAWAN_LELAH"
        : maxWorkStreak === 7
          ? "PERLU_PERHATIAN"
          : "AMAN";

    const shortShiftRatio =
      totalMasuk > 0 ? Math.round((shortShiftCount / totalMasuk) * 1000) / 1000 : 0;
    const isFixedFullRole =
      normalizeCode(employee.defaultShift) === "FULL" ||
      (totalMasuk > 0 && fullCount === totalMasuk);
    const isDailyWorker =
      normalizeCode(employee.employmentType) === "DAILY_WORKER" ||
      normalizeCode(employee.jobdesk) === "DAILY WORKER";

    return {
      employeeId: employee.id,
      name: employee.name,
      jobdesk: employee.jobdesk,
      divisionName: employee.divisionName,
      sortOrder: employee.sortOrder ?? 0,
      isFixedFullRole,
      isDailyWorker,
      totalMasuk,
      totalOff,
      pagiCount,
      midHpCount,
      closingCount,
      shortShiftCount,
      shortShiftRatio,
      modCount,
      fullCount,
      bkoCount,
      bkoBranches,
      estimatedHours: round1(estimatedHours),
      weekendOffCount,
      sundayOffCount,
      weekendOffDates,
      clopeningCount,
      clopeningEvents,
      maxWorkStreak,
      streakAttentionEvents,
      streakAlertEvents,
      workStreakEvents,
      fatigueStatus,
      hasFatigueAlert: fatigueStatus === "RAWAN_LELAH",
      bakingCount: bakingCounts.get(employee.id) ?? 0,
    };
  });

  // 4. Weekend Fairness relative to team average
  const totalWeekendOffs = interimStats.reduce(
    (sum, s) => sum + s.weekendOffCount,
    0
  );
  const teamAverageWeekendOff =
    interimStats.length > 0
      ? Math.round((totalWeekendOffs / interimStats.length) * 100) / 100
      : 0;

  const interimWithWeekend = interimStats.map((stat) => {
    const diff =
      Math.round((stat.weekendOffCount - teamAverageWeekendOff) * 100) / 100;
    let weekendFairnessStatus: WeekendFairnessStatus = "BALANCED";
    if (diff <= -0.5) {
      weekendFairnessStatus = "BELOW_AVG";
    } else if (diff >= 0.75) {
      weekendFairnessStatus = "ABOVE_AVG";
    }

    return {
      ...stat,
      weekendOffDiff: diff,
      weekendFairnessStatus,
    };
  });

  // 4b. Division-level Workload Fairness (HP 5.5h share, Closing share & Estimated Hours)
  const divisionPools = new Map<
    string,
    {
      avgHours: number;
      avgShortRatio: number;
      avgClosingRatio: number;
      memberCount: number;
    }
  >();

  const groupedPoolStats = new Map<string, typeof interimWithWeekend>();
  for (const stat of interimWithWeekend) {
    if (stat.totalMasuk === 0 || stat.isFixedFullRole || stat.isDailyWorker) {
      continue;
    }
    const divKey = normalizeCode(stat.divisionName);
    const list = groupedPoolStats.get(divKey) ?? [];
    list.push(stat);
    groupedPoolStats.set(divKey, list);
  }

  for (const [divKey, pool] of groupedPoolStats.entries()) {
    const totalPoolMasuk = pool.reduce((sum, m) => sum + m.totalMasuk, 0);
    const totalPoolHours = pool.reduce((sum, m) => sum + m.estimatedHours, 0);
    const totalPoolShort = pool.reduce((sum, m) => sum + m.shortShiftCount, 0);
    const totalPoolClosing = pool.reduce((sum, m) => sum + m.closingCount, 0);

    divisionPools.set(divKey, {
      avgHours: pool.length > 0 ? round1(totalPoolHours / pool.length) : 0,
      avgShortRatio: totalPoolMasuk > 0 ? totalPoolShort / totalPoolMasuk : 0,
      avgClosingRatio: totalPoolMasuk > 0 ? totalPoolClosing / totalPoolMasuk : 0,
      memberCount: pool.length,
    });
  }

  const employeeAnalytics: EmployeeMonthlyAnalytics[] = interimWithWeekend.map(
    (stat) => {
      if (stat.totalMasuk === 0) {
        return {
          ...stat,
          divisionAvgHours: 0,
          hoursDiffFromDivisionAvg: 0,
          fairnessScore: 100,
          workloadFairnessStatus: "BELUM_ADA_DATA",
        };
      }

      if (stat.isFixedFullRole || stat.isDailyWorker) {
        return {
          ...stat,
          divisionAvgHours: stat.estimatedHours,
          hoursDiffFromDivisionAvg: 0,
          fairnessScore: 100,
          workloadFairnessStatus: "SEIMBANG",
        };
      }

      const pool = divisionPools.get(normalizeCode(stat.divisionName));
      if (!pool || pool.memberCount <= 1) {
        return {
          ...stat,
          divisionAvgHours: stat.estimatedHours,
          hoursDiffFromDivisionAvg: 0,
          fairnessScore: 100,
          workloadFairnessStatus: "SEIMBANG",
        };
      }

      const shortRatioDelta = stat.shortShiftRatio - pool.avgShortRatio;
      const closingRatio = stat.closingCount / stat.totalMasuk;
      const closingRatioDelta = closingRatio - pool.avgClosingRatio;
      const hoursDiff = round1(stat.estimatedHours - pool.avgHours);

      let workloadFairnessStatus: WorkloadFairnessStatus = "SEIMBANG";
      if (
        shortRatioDelta >= 0.12 ||
        (pool.avgHours > 0 && hoursDiff <= -10 && shortRatioDelta > 0.05)
      ) {
        workloadFairnessStatus = "TERLALU_BANYAK_HP";
      } else if (
        (shortRatioDelta <= -0.12 && pool.avgShortRatio >= 0.1) ||
        (pool.avgHours > 0 && hoursDiff >= 10 && shortRatioDelta < -0.05)
      ) {
        workloadFairnessStatus = "MINIM_HP";
      }

      const hpPenalty = Math.abs(shortRatioDelta) * 100;
      const closingPenalty = Math.abs(closingRatioDelta) * 35;
      const weekendPenalty = Math.abs(stat.weekendOffDiff) * 5;
      const fairnessScore = Math.max(
        0,
        Math.min(
          100,
          Math.round(100 - hpPenalty - closingPenalty - weekendPenalty)
        )
      );

      return {
        ...stat,
        divisionAvgHours: pool.avgHours,
        hoursDiffFromDivisionAvg: hoursDiff,
        fairnessScore,
        workloadFairnessStatus,
      };
    }
  );

  // 5. Summary KPIs
  const totalWorkingDays = employeeAnalytics.reduce(
    (sum, e) => sum + e.totalMasuk,
    0
  );
  const totalOffDays = employeeAnalytics.reduce(
    (sum, e) => sum + e.totalOff,
    0
  );
  const totalScheduledDays = totalWorkingDays + totalOffDays;
  const attendanceRatePercent =
    totalScheduledDays > 0
      ? Math.round((totalWorkingDays / totalScheduledDays) * 1000) / 10
      : 0;

  const totalEstimatedHours = round1(
    employeeAnalytics.reduce((sum, e) => sum + e.estimatedHours, 0)
  );
  const scheduledEmployees = employeeAnalytics.filter((e) => e.totalMasuk > 0);
  const scheduledCrewCount = scheduledEmployees.length;
  const averageEstimatedHours =
    scheduledCrewCount > 0
      ? round1(
          scheduledEmployees.reduce((sum, e) => sum + e.estimatedHours, 0) /
            scheduledCrewCount
        )
      : 0;
  const averageFairnessScore =
    scheduledCrewCount > 0
      ? Math.round(
          scheduledEmployees.reduce((sum, e) => sum + e.fairnessScore, 0) /
            scheduledCrewCount
        )
      : 100;
  const balancedFairnessCount = scheduledEmployees.filter(
    (e) => e.workloadFairnessStatus === "SEIMBANG"
  ).length;
  const fairnessImbalanceCount = scheduledEmployees.filter(
    (e) =>
      e.workloadFairnessStatus === "TERLALU_BANYAK_HP" ||
      e.workloadFairnessStatus === "MINIM_HP"
  ).length;

  const totalBkoDays = employeeAnalytics.reduce((sum, e) => sum + e.bkoCount, 0);
  const bkoBreakdown: BkoBranchBreakdownItem[] = Array.from(
    globalBkoBranches.entries()
  )
    .map(([branchCode, count]) => ({ branchCode, count }))
    .sort((a, b) => b.count - a.count || a.branchCode.localeCompare(b.branchCode));

  const totalClopeningAlerts = employeeAnalytics.reduce(
    (sum, e) => sum + e.clopeningCount,
    0
  );
  const totalStreakAttentionEvents = employeeAnalytics.reduce(
    (sum, e) => sum + e.streakAttentionEvents,
    0
  );
  const totalStreakAlerts = employeeAnalytics.reduce(
    (sum, e) => sum + e.streakAlertEvents,
    0
  );
  const totalFatigueAlerts = totalClopeningAlerts + totalStreakAlerts;

  const lowestWeekendOffCount =
    employeeAnalytics.length > 0
      ? Math.min(...employeeAnalytics.map((e) => e.weekendOffCount))
      : 0;

  const lowestWeekendOffEmployees =
    employeeAnalytics.length > 0
      ? employeeAnalytics
          .filter((e) => e.weekendOffCount === lowestWeekendOffCount)
          .map((e) => ({
            id: e.employeeId,
            name: e.name,
            count: e.weekendOffCount,
          }))
      : [];

  const weekendOffTakers: WeekendOffTakerItem[] = employeeAnalytics
    .filter((e) => e.weekendOffCount > 0)
    .map((e) => {
      const sundayOffCount = e.weekendOffDates.filter(
        (d) => d.dayOfWeek === 7
      ).length;
      const saturdayOffCount = e.weekendOffDates.filter(
        (d) => d.dayOfWeek === 6
      ).length;
      const fridayOffCount = e.weekendOffDates.filter(
        (d) => d.dayOfWeek === 5
      ).length;
      return {
        id: e.employeeId,
        name: e.name,
        divisionName: e.divisionName,
        totalWeekendOff: e.weekendOffCount,
        sundayOffCount,
        saturdayOffCount,
        fridayOffCount,
        dates: e.weekendOffDates,
      };
    })
    .sort(
      (a, b) =>
        b.sundayOffCount - a.sundayOffCount ||
        b.totalWeekendOff - a.totalWeekendOff ||
        a.name.localeCompare(b.name)
    );

  const totalWeekendOffInstances = weekendOffTakers.reduce(
    (sum, item) => sum + item.totalWeekendOff,
    0
  );
  const totalSundayOffInstances = weekendOffTakers.reduce(
    (sum, item) => sum + item.sundayOffCount,
    0
  );

  // 6. Cafe BAKING Rotation
  const bakingRotation: BakingRotationItem[] = employeeAnalytics
    .filter((e) => normalizeCode(e.divisionName) === "CAFE")
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((e) => ({
      employeeId: e.employeeId,
      name: e.name,
      jobdesk: e.jobdesk,
      count: e.bakingCount,
    }));

  const maxBakingCount =
    bakingRotation.length > 0
      ? Math.max(...bakingRotation.map((b) => b.count))
      : 0;
  const totalBakingAssigned = bakingRotation.reduce(
    (sum, b) => sum + b.count,
    0
  );

  return {
    month,
    employees: employeeAnalytics,
    summary: {
      totalWorkingDays,
      totalOffDays,
      attendanceRatePercent,
      totalEstimatedHours,
      averageEstimatedHours,
      averageFairnessScore,
      scheduledCrewCount,
      balancedFairnessCount,
      fairnessImbalanceCount,
      totalBkoDays,
      bkoBreakdown,
      totalClopeningAlerts,
      totalStreakAttentionEvents,
      totalStreakAlerts,
      totalFatigueAlerts,
      teamAverageWeekendOff,
      lowestWeekendOffCount,
      lowestWeekendOffEmployees,
      totalWeekendOffInstances,
      totalSundayOffInstances,
      weekendOffTakers,
    },
    bakingRotation,
    maxBakingCount,
    totalBakingAssigned,
  };
}
