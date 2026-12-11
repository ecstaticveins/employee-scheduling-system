import {
  addDaysISO,
  getISODayOfWeek,
  getIndonesianDayName,
} from "./date-utils";

export interface ScheduleEmployee {
  id: string;
  name: string;
  jobdesk: string;
  divisionName: string;
  isBackup: boolean;
  isActive: boolean;
  defaultShift: string | null;
  sortOrder?: number;
}

export interface ScheduleEntryInput {
  employeeId: string;
  shiftDate: string; // 'YYYY-MM-DD'
  shiftCode: string; // '' means empty cell
  branchCode?: string; // defaults to homeBranchCode
  isAutoFilled?: boolean;
}

export interface AutoFillInstruction {
  employeeId: string;
  shiftDate: string;
  shiftCode: "P" | "HP/S";
  is_auto_filled: true;
}

export type PreviousSundayStatus = "ALREADY_P" | "NEEDS_P_REMINDER";

export interface ApplyRestPatternAutoFillParams {
  employee: Pick<ScheduleEmployee, "id" | "isBackup">;
  targetDate: string;
  weekStartDate: string;
  weekEndDate?: string;
  entries: ScheduleEntryInput[];
  /**
   * Optional previous Sunday entry (D - 1) when targetDate falls on Monday.
   * Pass `null` if previous week exists in DB without an entry on Sunday.
   * Omit (`undefined`) if no previous week schedule data is available.
   */
  previousSundayEntry?: ScheduleEntryInput | null;
}

export interface RestPatternAutoFillResult {
  instructions: AutoFillInstruction[];
  previousSundayStatus?: PreviousSundayStatus;
  needsWeekendChoice: boolean;
  weekendChoiceDate?: string;
}

export interface DailyHeadcount {
  date: string;
  totalMasuk: number;
  totalOff: number;
  physicalHomeCount: number;
  bkoCount: number;
}

export type ScheduleWarningType =
  | "GUIDE_UNDERSTAFFED"
  | "CLOPENING_RISK"
  | "WEEKEND_OFF";

export interface ScheduleWarning {
  type: ScheduleWarningType;
  date: string;
  employeeId?: string;
  employeeName?: string;
  message: string;
  meta?: {
    actualCount?: number;
    requiredCount?: number;
    previousDate?: string;
    previousShift?: string;
    nextShift?: string;
  };
}

function normalizeCode(code: string | null | undefined): string {
  return (code ?? "").trim().toUpperCase();
}

function entryKey(employeeId: string, shiftDate: string): string {
  return `${employeeId}::${shiftDate}`;
}

function buildEntryMap(
  entries: ScheduleEntryInput[]
): Map<string, ScheduleEntryInput> {
  const map = new Map<string, ScheduleEntryInput>();
  for (const entry of entries) {
    map.set(entryKey(entry.employeeId, entry.shiftDate), entry);
  }
  return map;
}

function isCellEmpty(entry: ScheduleEntryInput | undefined | null): boolean {
  return !entry || normalizeCode(entry.shiftCode) === "";
}

function isWithinRange(
  date: string,
  startDate: string,
  endDate: string
): boolean {
  return date >= startDate && date <= endDate;
}

/**
 * Applies the P -> OFF -> HP/S rest pattern when a regular employee is set to OFF on targetDate.
 */
export function applyRestPatternAutoFill(
  params: ApplyRestPatternAutoFillParams
): RestPatternAutoFillResult {
  const {
    employee,
    targetDate,
    weekStartDate,
    weekEndDate = addDaysISO(weekStartDate, 6),
    entries,
    previousSundayEntry,
  } = params;

  if (employee.isBackup) {
    return {
      instructions: [],
      needsWeekendChoice: false,
    };
  }

  const entryMap = buildEntryMap(entries);
  const instructions: AutoFillInstruction[] = [];
  let previousSundayStatus: PreviousSundayStatus | undefined;
  let needsWeekendChoice = false;
  let weekendChoiceDate: string | undefined;

  const prevDate = addDaysISO(targetDate, -1);
  const nextDate = addDaysISO(targetDate, 1);

  // Check D - 1
  if (isWithinRange(prevDate, weekStartDate, weekEndDate)) {
    const prevEntry = entryMap.get(entryKey(employee.id, prevDate));
    if (isCellEmpty(prevEntry)) {
      instructions.push({
        employeeId: employee.id,
        shiftDate: prevDate,
        shiftCode: "P",
        is_auto_filled: true,
      });
    }
  } else if (getISODayOfWeek(targetDate) === 1) {
    const resolvedPrevSunday =
      previousSundayEntry !== undefined
        ? previousSundayEntry
        : entryMap.get(entryKey(employee.id, prevDate));

    if (resolvedPrevSunday !== undefined) {
      previousSundayStatus =
        normalizeCode(resolvedPrevSunday?.shiftCode) === "P"
          ? "ALREADY_P"
          : "NEEDS_P_REMINDER";
    }
  }

  // Check D + 1
  if (isWithinRange(nextDate, weekStartDate, weekEndDate)) {
    const nextEntry = entryMap.get(entryKey(employee.id, nextDate));
    if (isCellEmpty(nextEntry)) {
      const nextIsoDay = getISODayOfWeek(nextDate);
      if (nextIsoDay >= 1 && nextIsoDay <= 5) {
        instructions.push({
          employeeId: employee.id,
          shiftDate: nextDate,
          shiftCode: "HP/S",
          is_auto_filled: true,
        });
      } else {
        needsWeekendChoice = true;
        weekendChoiceDate = nextDate;
      }
    }
  }

  return {
    instructions,
    ...(previousSundayStatus ? { previousSundayStatus } : {}),
    needsWeekendChoice,
    ...(weekendChoiceDate ? { weekendChoiceDate } : {}),
  };
}

/**
 * Calculates daily headcount metrics (Senin-Minggu), separating physical home-branch presence vs BKO.
 */
export function calculateDailyHeadcount(params: {
  dates: string[];
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  homeBranchCode?: string;
}): DailyHeadcount[] {
  const { dates, employees, entries, homeBranchCode = "TSM" } = params;
  const normalizedHome = normalizeCode(homeBranchCode);
  const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));
  const entryMap = buildEntryMap(entries);

  return dates.map((date) => {
    let totalMasuk = 0;
    let totalOff = 0;
    let bkoCount = 0;

    for (const employee of employees) {
      if (!employee.isActive) continue;

      const entry = entryMap.get(entryKey(employee.id, date));
      if (!entry) continue;

      const code = normalizeCode(entry.shiftCode);
      if (!code || code === "X") continue;

      if (code === "OFF") {
        if (!employeeMap.get(employee.id)?.isBackup) {
          totalOff += 1;
        }
        continue;
      }

      totalMasuk += 1;
      const entryBranch = normalizeCode(entry.branchCode || normalizedHome);
      if (entryBranch !== normalizedHome) {
        bkoCount += 1;
      }
    }

    return {
      date,
      totalMasuk,
      totalOff,
      physicalHomeCount: totalMasuk - bkoCount,
      bkoCount,
    };
  });
}

/**
 * Filters active non-backup CAFE employees eligible for daily BAKING duty on targetDate.
 */
export function getAvailableBakingCrew(params: {
  targetDate: string;
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  homeBranchCode?: string;
}): ScheduleEmployee[] {
  const { targetDate, employees, entries, homeBranchCode = "TSM" } = params;
  const normalizedHome = normalizeCode(homeBranchCode);
  const entryMap = buildEntryMap(entries);

  return employees
    .filter((employee) => {
      if (!employee.isActive || employee.isBackup) return false;
      if (normalizeCode(employee.divisionName) !== "CAFE") return false;

      const entry = entryMap.get(entryKey(employee.id, targetDate));
      if (!entry) return false;

      const code = normalizeCode(entry.shiftCode);
      if (!code || code === "OFF" || code === "X") return false;

      const entryBranch = normalizeCode(entry.branchCode || normalizedHome);
      if (entryBranch !== normalizedHome) return false;

      return true;
    })
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/**
 * Validates non-blocking operational warnings per day:
 * - GUIDE_UNDERSTAFFED (< 2 active Guide staff + Cashier P (Guide))
 * - CLOPENING_RISK (S on day D followed by P or HP on day D+1)
 * - WEEKEND_OFF (regular employee scheduled OFF on Friday, Saturday, or Sunday)
 */
export function validateScheduleWarnings(params: {
  dates: string[];
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  homeBranchCode?: string;
  previousSundayEntries?: ScheduleEntryInput[];
}): ScheduleWarning[] {
  const {
    dates,
    employees,
    entries,
    homeBranchCode = "TSM",
    previousSundayEntries = [],
  } = params;

  const normalizedHome = normalizeCode(homeBranchCode);
  const activeEmployees = employees.filter((emp) => emp.isActive);
  const entryMap = buildEntryMap([...previousSundayEntries, ...entries]);
  const warnings: ScheduleWarning[] = [];

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const isoDay = getISODayOfWeek(date);
    let guideStaffCount = 0;

    for (const employee of activeEmployees) {
      const entry = entryMap.get(entryKey(employee.id, date));
      const code = normalizeCode(entry?.shiftCode);
      const entryBranch = normalizeCode(entry?.branchCode || normalizedHome);

      // 1. Count Guide staffing at home branch
      if (code && code !== "OFF" && code !== "X" && entryBranch === normalizedHome) {
        const isGuideDivision = normalizeCode(employee.divisionName) === "GUIDE";
        const isCrossGuideCashier =
          normalizeCode(employee.jobdesk) === "CASHIER" && code === "P (GUIDE)";

        if (isGuideDivision || isCrossGuideCashier) {
          guideStaffCount += 1;
        }
      }

      // 2. WEEKEND_OFF: regular employee OFF on Friday (5), Saturday (6), or Sunday (7)
      if (!employee.isBackup && code === "OFF" && isoDay >= 5) {
        warnings.push({
          type: "WEEKEND_OFF",
          date,
          employeeId: employee.id,
          employeeName: employee.name,
          message: `${employee.name} dijadwalkan OFF pada hari ${getIndonesianDayName(date)}.`,
        });
      }

      // 3. CLOPENING_RISK: S on previous day -> P or HP on current date
      const prevDate = i > 0 ? dates[i - 1] : addDaysISO(date, -1);
      if (i > 0 || previousSundayEntries.length > 0) {
        const prevEntry = entryMap.get(entryKey(employee.id, prevDate));
        const prevCode = normalizeCode(prevEntry?.shiftCode);

        if (
          prevCode === "S" &&
          (code === "P" || code === "HP" || code === "P (GUIDE)")
        ) {
          warnings.push({
            type: "CLOPENING_RISK",
            date,
            employeeId: employee.id,
            employeeName: employee.name,
            message: `${employee.name} berisiko clopening: shift S (${getIndonesianDayName(prevDate)}) diikuti ${entry?.shiftCode.trim()} (${getIndonesianDayName(date)}).`,
            meta: {
              previousDate: prevDate,
              previousShift: prevEntry?.shiftCode.trim(),
              nextShift: entry?.shiftCode.trim(),
            },
          });
        }
      }
    }

    if (guideStaffCount < 2) {
      warnings.push({
        type: "GUIDE_UNDERSTAFFED",
        date,
        message: `${getIndonesianDayName(date)}: Slot Guide kurang (${guideStaffCount}/2) — tugaskan Cashier P (Guide) atau aktifkan Backup.`,
        meta: {
          actualCount: guideStaffCount,
          requiredCount: 2,
        },
      });
    }
  }

  return warnings;
}
