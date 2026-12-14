import {
  addDaysISO,
  getISODayOfWeek,
  getIndonesianDayName,
  getWeekDatesISO,
} from "./date-utils";

export type SupervisorRole = "LEAD" | "SUPPORT" | null;

export type EmploymentType =
  | "MANAGEMENT"
  | "SUPERVISORY"
  | "COORDINATOR"
  | "CREW"
  | "DAILY_WORKER"
  | "OUTSOURCING";

export interface ScheduleEmployee {
  id: string;
  name: string;
  jobdesk: string;
  jobdeskId?: string | null;
  divisionName: string;
  isBackup: boolean;
  isActive: boolean;
  defaultShift: string | null;
  sortOrder?: number;
  // Structured attributes populated from master `public.jobdesks`:
  supervisorRole?: SupervisorRole;
  employmentType?: EmploymentType | string | null;
  canCoverGuide?: boolean;
  bakingPriority?: number | null;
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
  | "WEEKEND_OFF"
  | "STREAK_RISK"
  | "SUPERVISOR_OVERLAP";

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
    streakDays?: number;
    streakStartDate?: string;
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

function resolveSupervisorRole(employee: ScheduleEmployee): SupervisorRole {
  if (employee.supervisorRole !== undefined) {
    return employee.supervisorRole;
  }

  // Legacy fallback only when callers omit master jobdesk metadata (e.g. unit tests)
  const job = normalizeCode(employee.jobdesk);
  const div = normalizeCode(employee.divisionName);
  const name = normalizeCode(employee.name);

  if (
    job === "LEAD SUPERVISOR" ||
    job === "ASSISTANT MANAGER" ||
    job === "MANAGER"
  ) {
    return "LEAD";
  }
  if (job === "SUPPORT SUPERVISOR") {
    return "SUPPORT";
  }
  if (job === "SUPERVISOR") {
    return div === "CAFE" || name === "PUTRI" ? "LEAD" : "SUPPORT";
  }
  return null;
}

function isGuideCoverEligible(employee: ScheduleEmployee): boolean {
  if (employee.canCoverGuide !== undefined) {
    return (
      Boolean(employee.canCoverGuide) &&
      normalizeCode(employee.divisionName) === "CAFE"
    );
  }
  const job = normalizeCode(employee.jobdesk);
  return (
    normalizeCode(employee.divisionName) === "CAFE" &&
    (job === "CASHIER" || job === "KEPALA KASIR")
  );
}

function resolveBakingPriority(employee: ScheduleEmployee): number | null {
  if (employee.bakingPriority !== undefined) {
    return employee.bakingPriority;
  }
  const job = normalizeCode(employee.jobdesk);
  if (job.includes("COMMIES") || job.includes("MIXOLOGIST")) return 1;
  if (job === "CASHIER" || job === "KEPALA KASIR") return 2;
  return null;
}

/**
 * Validates non-blocking operational warnings per day:
 * - GUIDE_UNDERSTAFFED (< 2 active Guide staff + Cashier P (Guide))
 * - CLOPENING_RISK (S or HP/S on day D followed by P, HP, or P (Guide) on day D+1)
 * - WEEKEND_OFF (regular employee scheduled OFF on Friday, Saturday, or Sunday)
 * - STREAK_RISK (cross-week continuous working days >= streakThreshold without OFF)
 * - SUPERVISOR_OVERLAP (Lead & Support SPV scheduled on the same shift band on the same day)
 */
export function validateScheduleWarnings(params: {
  dates: string[];
  employees: ScheduleEmployee[];
  entries: ScheduleEntryInput[];
  homeBranchCode?: string;
  previousSundayEntries?: ScheduleEntryInput[];
  previousWeekEntries?: ScheduleEntryInput[];
  includeStreakWarnings?: boolean;
  streakThreshold?: number;
}): ScheduleWarning[] {
  const {
    dates,
    employees,
    entries,
    homeBranchCode = "TSM",
    previousSundayEntries = [],
    previousWeekEntries = [],
    includeStreakWarnings = true,
    streakThreshold = 8,
  } = params;

  const normalizedHome = normalizeCode(homeBranchCode);
  const activeEmployees = employees.filter((emp) => emp.isActive);
  const entryMap = buildEntryMap([
    ...previousSundayEntries,
    ...previousWeekEntries,
    ...entries,
  ]);
  const warnings: ScheduleWarning[] = [];

  const leadSpv = activeEmployees.find(
    (e) => !e.isBackup && resolveSupervisorRole(e) === "LEAD"
  );
  const supportSpv = activeEmployees.find(
    (e) =>
      !e.isBackup &&
      e.id !== leadSpv?.id &&
      resolveSupervisorRole(e) === "SUPPORT"
  );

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
          isGuideCoverEligible(employee) && code === "P (GUIDE)";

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

      // 3. CLOPENING_RISK: S or HP/S on previous day -> P, HP, or P (Guide) on current date
      const prevDate = i > 0 ? dates[i - 1] : addDaysISO(date, -1);
      if (i > 0 || previousSundayEntries.length > 0 || previousWeekEntries.length > 0) {
        const prevEntry = entryMap.get(entryKey(employee.id, prevDate));
        const prevCode = normalizeCode(prevEntry?.shiftCode);

        if (
          (prevCode === "S" || prevCode === "HP/S") &&
          (code === "P" || code === "HP" || code === "P (GUIDE)")
        ) {
          warnings.push({
            type: "CLOPENING_RISK",
            date,
            employeeId: employee.id,
            employeeName: employee.name,
            message: `${employee.name} berisiko clopening: shift ${prevEntry?.shiftCode.trim()} (${getIndonesianDayName(prevDate)}) diikuti ${entry?.shiftCode.trim()} (${getIndonesianDayName(date)}).`,
            meta: {
              previousDate: prevDate,
              previousShift: prevEntry?.shiftCode.trim(),
              nextShift: entry?.shiftCode.trim(),
            },
          });
        }
      }
    }

    // 4. SUPERVISOR_OVERLAP: Putri & Akbar working at home branch on the exact same shift band
    if (leadSpv && supportSpv && leadSpv.id !== supportSpv.id) {
      const leadEntry = entryMap.get(entryKey(leadSpv.id, date));
      const supEntry = entryMap.get(entryKey(supportSpv.id, date));
      const leadCode = normalizeCode(leadEntry?.shiftCode);
      const supCode = normalizeCode(supEntry?.shiftCode);
      const leadBranch = normalizeCode(leadEntry?.branchCode || normalizedHome);
      const supBranch = normalizeCode(supEntry?.branchCode || normalizedHome);

      if (
        isWorkingShift(leadCode) &&
        isWorkingShift(supCode) &&
        leadBranch === normalizedHome &&
        supBranch === normalizedHome
      ) {
        const bothMorning = isMorningShift(leadCode) && isMorningShift(supCode);
        const bothClosing =
          (isClosingShift(leadCode) || leadCode === "MOD") &&
          (isClosingShift(supCode) || supCode === "MOD");
        const bothMiddle = leadCode === "M" && supCode === "M";

        if (bothMorning || bothClosing || bothMiddle) {
          const overlapLabel = bothMorning
            ? "sama-sama shift Pagi (closing berisiko kosong SPV)"
            : bothClosing
              ? "sama-sama shift Closing (pagi berisiko kosong SPV)"
              : "sama-sama shift Middle (M)";
          warnings.push({
            type: "SUPERVISOR_OVERLAP",
            date,
            message: `${getIndonesianDayName(date)}: ${leadSpv.name} & ${supportSpv.name} ${overlapLabel}.`,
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

  // 4. STREAK_RISK: continuous working stretch >= streakThreshold across prevWeek + current week
  if (includeStreakWarnings && dates.length > 0 && streakThreshold >= 1) {
    const weekStart = dates[0];

    for (const employee of activeEmployees) {
      if (employee.isBackup) continue;

      let priorStreak = 0;
      let streakStartDate = weekStart;
      for (let offset = 1; offset <= 14; offset += 1) {
        const checkDate = addDaysISO(weekStart, -offset);
        const checkCode = normalizeCode(
          entryMap.get(entryKey(employee.id, checkDate))?.shiftCode
        );
        if (!checkCode || checkCode === "OFF" || checkCode === "X") {
          break;
        }
        priorStreak += 1;
        streakStartDate = checkDate;
      }

      let currentStreak = priorStreak;
      let peakStreak = 0;
      let peakDate = "";
      let hasActiveWorkInStretch = false;
      let currentStart = priorStreak > 0 ? streakStartDate : "";

      const flushStretch = () => {
        if (hasActiveWorkInStretch && peakStreak >= streakThreshold && peakDate) {
          warnings.push({
            type: "STREAK_RISK",
            date: peakDate,
            employeeId: employee.id,
            employeeName: employee.name,
            message: `${employee.name} bekerja ${peakStreak} hari beruntun tanpa OFF (sejak ${getIndonesianDayName(currentStart)}, ${currentStart.slice(8)}/${currentStart.slice(5, 7)} — pertimbangkan beri OFF lebih awal).`,
            meta: {
              streakDays: peakStreak,
              streakStartDate: currentStart,
            },
          });
        }
      };

      for (const date of dates) {
        const code = normalizeCode(
          entryMap.get(entryKey(employee.id, date))?.shiftCode
        );
        if (code && code !== "OFF" && code !== "X") {
          if (!hasActiveWorkInStretch && priorStreak === 0) {
            currentStart = date;
          }
          currentStreak += 1;
          hasActiveWorkInStretch = true;
          if (currentStreak >= peakStreak) {
            peakStreak = currentStreak;
            peakDate = date;
          }
        } else {
          flushStretch();
          currentStreak = 0;
          priorStreak = 0;
          peakStreak = 0;
          peakDate = "";
          hasActiveWorkInStretch = false;
          currentStart = "";
        }
      }

      flushStretch();
    }
  }

  return warnings;
}

export interface WeeklyAutoFillScheduleInput {
  startDate: string;
  endDate?: string;
  dates?: string[];
}

export interface WeeklyAutoFillDivisionInput {
  id: string;
  name: string;
  sortOrder?: number;
}

export interface WeeklyAutoFillDailyTaskInput {
  taskDate: string;
  taskName: string;
  employeeId: string | null;
}

export interface GenerateWeeklyAutoFillParams {
  schedule: WeeklyAutoFillScheduleInput;
  divisions: WeeklyAutoFillDivisionInput[];
  employees: ScheduleEmployee[];
  existingEntries: ScheduleEntryInput[];
  previousWeekEntries?: ScheduleEntryInput[];
  existingDailyTasks?: WeeklyAutoFillDailyTaskInput[];
  monthlyBakingCounts?: Record<string, number>;
  homeBranchCode?: string;
}

export interface GeneratedShiftCell {
  employeeId: string;
  shiftDate: string;
  shiftCode: string;
  branchCode: string;
  isAutoFilled: true;
}

export interface GeneratedBakingTask {
  taskDate: string;
  taskName: "BAKING";
  employeeId: string;
}

export interface GenerateWeeklyAutoFillResult {
  newEntries: GeneratedShiftCell[];
  newDailyTasks: GeneratedBakingTask[];
  allEntries: ScheduleEntryInput[];
  stats: {
    filledCellsCount: number;
    assignedOffCount: number;
    assignedBakingCount: number;
  };
}

function isMorningShift(code: string): boolean {
  const c = normalizeCode(code);
  return c === "P" || c === "HP" || c === "P (GUIDE)";
}

function isClosingShift(code: string): boolean {
  const c = normalizeCode(code);
  return c === "S" || c === "HP/S";
}

function isWorkingShift(code: string): boolean {
  const c = normalizeCode(code);
  return c !== "" && c !== "OFF" && c !== "X";
}

/**
 * Smart 5-stage Hybrid Weekly Auto-Fill that strictly fills ONLY empty cells
 * without ever overwriting existing entries or daily tasks:
 * 1. Rotate weekly OFF first (preventing >= 8d fatigue streaks & SPV dual-OFF)
 * 2. Lock P -> OFF -> HP/S recovery pattern & anti-clopening
 * 3. Schedule Lead SPV (PUTRI) -> Support SPV (AKBAR) coverage (never overlapping bands; sole SPV takes 'M')
 * 4. Fill remaining cells balanced per sub-jobdesk & division (with >= 2 Guide coverage)
 * 5. Rotate BAKING (CAFE) prioritizing morning/mid Kitchen/Barista crew with lowest monthly count
 */
export function generateWeeklyAutoFill(
  params: GenerateWeeklyAutoFillParams
): GenerateWeeklyAutoFillResult {
  const {
    schedule,
    divisions,
    employees,
    existingEntries,
    previousWeekEntries = [],
    existingDailyTasks = [],
    monthlyBakingCounts = {},
    homeBranchCode = "TSM",
  } = params;

  const normalizedHome = normalizeCode(homeBranchCode) || "TSM";
  const dates =
    schedule.dates && schedule.dates.length === 7
      ? schedule.dates
      : getWeekDatesISO(schedule.startDate);

  const activeEmployees = employees.filter((emp) => emp.isActive);
  const regularSchedulable = activeEmployees.filter(
    (emp) => !emp.isBackup && !(emp.defaultShift ?? "").trim()
  );

  // Seed workingMap strictly with non-empty existingEntries
  const workingMap = new Map<string, ScheduleEntryInput>();
  for (const entry of existingEntries) {
    if (normalizeCode(entry.shiftCode) !== "") {
      workingMap.set(entryKey(entry.employeeId, entry.shiftDate), {
        ...entry,
        branchCode: entry.branchCode || normalizedHome,
      });
    }
  }

  const prevWeekMap = buildEntryMap(previousWeekEntries);
  const newEntries: GeneratedShiftCell[] = [];
  const generatedEntryIndexByKey = new Map<string, number>();
  let assignedOffCount = 0;

  function getEntry(employeeId: string, date: string): ScheduleEntryInput | undefined {
    return workingMap.get(entryKey(employeeId, date));
  }

  function getCellCode(employeeId: string, date: string): string {
    return normalizeCode(getEntry(employeeId, date)?.shiftCode);
  }

  function getCellBranch(employeeId: string, date: string): string {
    return normalizeCode(getEntry(employeeId, date)?.branchCode || normalizedHome);
  }

  function isCellAvailable(employeeId: string, date: string): boolean {
    return getCellCode(employeeId, date) === "";
  }

  function isWorkingAtHomeBranch(employeeId: string, date: string): boolean {
    const code = getCellCode(employeeId, date);
    return isWorkingShift(code) && getCellBranch(employeeId, date) === normalizedHome;
  }

  function isOffOrAway(employeeId: string, date: string): boolean {
    const code = getCellCode(employeeId, date);
    if (code === "OFF") return true;
    return isWorkingShift(code) && getCellBranch(employeeId, date) !== normalizedHome;
  }

  function placeCell(
    employeeId: string,
    date: string,
    shiftCode: string
  ): boolean {
    if (!isCellAvailable(employeeId, date)) return false;
    const key = entryKey(employeeId, date);
    workingMap.set(key, {
      employeeId,
      shiftDate: date,
      shiftCode,
      branchCode: normalizedHome,
      isAutoFilled: true,
    });
    generatedEntryIndexByKey.set(key, newEntries.length);
    newEntries.push({
      employeeId,
      shiftDate: date,
      shiftCode,
      branchCode: normalizedHome,
      isAutoFilled: true,
    });
    return true;
  }

  function upgradeGeneratedCell(
    employeeId: string,
    date: string,
    shiftCode: string
  ): boolean {
    const key = entryKey(employeeId, date);
    const idx = generatedEntryIndexByKey.get(key);
    if (idx === undefined) return false;

    const existingGenerated = newEntries[idx];
    newEntries[idx] = { ...existingGenerated, shiftCode };
    workingMap.set(key, {
      employeeId,
      shiftDate: date,
      shiftCode,
      branchCode: normalizedHome,
      isAutoFilled: true,
    });
    return true;
  }

  function getPrevDayCode(employeeId: string, dayIdx: number): string {
    const prevDate =
      dayIdx === 0 ? addDaysISO(dates[0], -1) : dates[dayIdx - 1];
    const source = dayIdx === 0 ? prevWeekMap : workingMap;
    return normalizeCode(source.get(entryKey(employeeId, prevDate))?.shiftCode);
  }

  function getNextDayCode(employeeId: string, dayIdx: number): string {
    if (dayIdx >= dates.length - 1) return "";
    return getCellCode(employeeId, dates[dayIdx + 1]);
  }

  function canPlaceMorning(employeeId: string, dayIdx: number): boolean {
    return !isClosingShift(getPrevDayCode(employeeId, dayIdx));
  }

  function canPlaceClosing(employeeId: string, dayIdx: number): boolean {
    return !isMorningShift(getNextDayCode(employeeId, dayIdx));
  }

  // Previous week metrics & prior continuous streak per employee
  const prevClosingCount = new Map<string, number>();
  const prevOffDayIdx = new Map<string, number>();
  const priorStreakByEmp = new Map<string, number>();

  for (const entry of previousWeekEntries) {
    const code = normalizeCode(entry.shiftCode);
    if (isClosingShift(code) || code === "MOD") {
      prevClosingCount.set(
        entry.employeeId,
        (prevClosingCount.get(entry.employeeId) ?? 0) + 1
      );
    }
    if (code === "OFF" && !prevOffDayIdx.has(entry.employeeId)) {
      const isoDay = getISODayOfWeek(entry.shiftDate); // 1..7
      prevOffDayIdx.set(entry.employeeId, isoDay - 1); // 0..6
    }
  }

  for (const emp of regularSchedulable) {
    let streak = 0;
    for (let offset = 1; offset <= 14; offset += 1) {
      const prevDate = addDaysISO(dates[0], -offset);
      const code = normalizeCode(
        prevWeekMap.get(entryKey(emp.id, prevDate))?.shiftCode
      );
      if (!isWorkingShift(code)) break;
      streak += 1;
    }
    priorStreakByEmp.set(emp.id, streak);
  }

  function countCurrentWeekShifts(employeeId: string) {
    let morning = 0;
    let closing = 0;
    let guideCross = 0;
    for (const date of dates) {
      const code = getCellCode(employeeId, date);
      if (isMorningShift(code)) morning += 1;
      if (isClosingShift(code) || code === "MOD") closing += 1;
      if (code === "P (GUIDE)") guideCross += 1;
    }
    return { morning, closing, guideCross };
  }

  // Identify Lead SPV (Assistant Manager / Lead Supervisor) & Support SPV (Supervisor)
  const putri = activeEmployees.find(
    (e) => !e.isBackup && resolveSupervisorRole(e) === "LEAD"
  );
  const akbar = activeEmployees.find(
    (e) =>
      !e.isBackup &&
      e.id !== putri?.id &&
      resolveSupervisorRole(e) === "SUPPORT"
  );

  function pickOppositeBandForPartner(
    partnerCode: string,
    targetEmpId: string,
    dayIdx: number
  ): "P" | "M" | "S" {
    if (isMorningShift(partnerCode)) {
      return canPlaceClosing(targetEmpId, dayIdx) ? "S" : "M";
    }
    if (isClosingShift(partnerCode) || partnerCode === "MOD") {
      return canPlaceMorning(targetEmpId, dayIdx) ? "P" : "M";
    }
    if (partnerCode === "M") {
      if (canPlaceMorning(targetEmpId, dayIdx)) return "P";
      if (canPlaceClosing(targetEmpId, dayIdx)) return "S";
      return "P";
    }
    return "M";
  }

  // --------------------------------------------------------------------------
  // TAHAP 1: Rotasi Jatah OFF Mingguan (Senin-Kamis utama, fallback Jumat)
  // Dijalankan sebelum pairing SPV agar Akbar tetap dapat OFF walau Putri penuh
  // --------------------------------------------------------------------------
  const divOffCounts = new Map<string, number[]>();
  const totalOffCounts = Array<number>(7).fill(0);

  for (const emp of regularSchedulable) {
    const divKey = normalizeCode(emp.divisionName);
    if (!divOffCounts.has(divKey)) {
      divOffCounts.set(divKey, Array<number>(7).fill(0));
    }
    const counts = divOffCounts.get(divKey)!;
    for (let d = 0; d < dates.length; d++) {
      if (getCellCode(emp.id, dates[d]) === "OFF") {
        counts[d] += 1;
        totalOffCounts[d] += 1;
      }
    }
  }

  // Sort OFF assignment: PUTRI (Lead) -> AKBAR (Support) -> rest of regular crew
  const offOrderEmployees = [...regularSchedulable].sort((a, b) => {
    const roleRank = (emp: ScheduleEmployee) => {
      if (putri && emp.id === putri.id) return 0;
      if (akbar && emp.id === akbar.id) return 1;
      return 2;
    };
    const rDiff = roleRank(a) - roleRank(b);
    if (rDiff !== 0) return rDiff;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });

  for (const emp of offOrderEmployees) {
    const alreadyHasOff = dates.some(
      (date) => getCellCode(emp.id, date) === "OFF"
    );
    if (alreadyHasOff) continue;

    const divKey = normalizeCode(emp.divisionName);
    const counts = divOffCounts.get(divKey)!;
    const lastOff = prevOffDayIdx.get(emp.id);
    const priorStreak = priorStreakByEmp.get(emp.id) ?? 0;

    const pickOffCandidate = (candidateIndices: number[]): number | null => {
      let bestIdx: number | null = null;
      let bestCost = Number.POSITIVE_INFINITY;

      for (const d of candidateIndices) {
        const date = dates[d];
        if (!isCellAvailable(emp.id, date)) continue;

        let spvConflict = 0;
        if (putri && akbar) {
          if (emp.id === putri.id && isOffOrAway(akbar.id, date)) {
            spvConflict = 1;
          } else if (emp.id === akbar.id && isOffOrAway(putri.id, date)) {
            spvConflict = 1;
          }
        }

        // Prevent cross-week >= 8-day continuous streak when placing OFF
        const resultingStreak = priorStreak + d;
        const streakPenalty =
          resultingStreak >= 8 ? 300 : resultingStreak === 7 ? 0.5 : 0;

        // If Akbar has no prior OFF reference, gently prefer days where Putri isn't already holding a morning/closing shift manually
        let spvManualTieBreaker = 0;
        if (akbar && putri && emp.id === akbar.id) {
          const putriManualCode = getCellCode(putri.id, date);
          if (isMorningShift(putriManualCode) || isClosingShift(putriManualCode)) {
            spvManualTieBreaker = 1.5;
          }
        }

        let rotationBonus = 0;
        if (lastOff !== undefined) {
          if (d === (lastOff + 1) % 7) rotationBonus = 6;
          else if (d === (lastOff + 2) % 7) rotationBonus = 4;
          else if (d === (lastOff + 1) % 4) rotationBonus = 3;
          else if (d === (lastOff + 2) % 4) rotationBonus = 2;
          else if (d === lastOff) rotationBonus = -3;
        }

        const cost =
          spvConflict * 500 +
          streakPenalty +
          counts[d] * 100 +
          totalOffCounts[d] * 1 +
          spvManualTieBreaker -
          rotationBonus;

        if (cost < bestCost) {
          bestCost = cost;
          bestIdx = d;
        }
      }

      return bestIdx;
    };

    // Primary Mon-Thu (0..3); fallback Friday (4) only if Mon-Thu already manually occupied
    const chosenDayIdx =
      pickOffCandidate([0, 1, 2, 3]) ?? pickOffCandidate([4]);

    if (chosenDayIdx !== null) {
      if (placeCell(emp.id, dates[chosenDayIdx], "OFF")) {
        assignedOffCount += 1;
        counts[chosenDayIdx] += 1;
        totalOffCounts[chosenDayIdx] += 1;
      }
    }
  }

  // --------------------------------------------------------------------------
  // TAHAP 2: Kunci Pola P -> OFF -> HP/S & Anti-Clopening
  // --------------------------------------------------------------------------
  for (const emp of activeEmployees) {
    if (emp.isBackup) continue;

    for (let d = 0; d < dates.length; d++) {
      if (getCellCode(emp.id, dates[d]) !== "OFF") continue;

      // D - 1 inside active week -> 'P' if empty and no clopening
      if (d - 1 >= 0 && isCellAvailable(emp.id, dates[d - 1])) {
        if (canPlaceMorning(emp.id, d - 1)) {
          placeCell(emp.id, dates[d - 1], "P");
        }
      }

      // D + 1 on Mon-Fri (indices 0..4) -> 'HP/S' if empty and no clopening
      if (d + 1 < dates.length) {
        const nextDate = dates[d + 1];
        const nextIsoDay = getISODayOfWeek(nextDate);
        if (
          nextIsoDay >= 1 &&
          nextIsoDay <= 5 &&
          isCellAvailable(emp.id, nextDate) &&
          canPlaceClosing(emp.id, d + 1)
        ) {
          placeCell(emp.id, nextDate, "HP/S");
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // TAHAP 3: Supervisor Coverage (PUTRI Lead -> AKBAR Support Gap Cover)
  // - Solo SPV di TSM (pasangan OFF/Luar Cabang) -> ambil 'M' (Middle)
  // - Berdua masuk di hari yang sama -> wajib berbeda band shift (P vs S/M)
  // --------------------------------------------------------------------------
  if (putri && akbar) {
    for (let d = 0; d < dates.length; d++) {
      const date = dates[d];
      const putriAwayOrOff = isOffOrAway(putri.id, date);
      const akbarAwayOrOff = isOffOrAway(akbar.id, date);
      const pCode = getCellCode(putri.id, date);
      const aCode = getCellCode(akbar.id, date);

      if (putriAwayOrOff && !akbarAwayOrOff) {
        if (aCode === "") {
          placeCell(akbar.id, date, "M");
        }
        continue;
      }

      if (akbarAwayOrOff && !putriAwayOrOff) {
        if (pCode === "") {
          placeCell(putri.id, date, "M");
        }
        continue;
      }

      if (!putriAwayOrOff && !akbarAwayOrOff) {
        if (isWorkingAtHomeBranch(putri.id, date) && aCode === "") {
          placeCell(
            akbar.id,
            date,
            pickOppositeBandForPartner(pCode, akbar.id, d)
          );
        } else if (isWorkingAtHomeBranch(akbar.id, date) && pCode === "") {
          placeCell(
            putri.id,
            date,
            pickOppositeBandForPartner(aCode, putri.id, d)
          );
        } else if (pCode === "" && aCode === "") {
          const pStats = countCurrentWeekShifts(putri.id);
          const aStats = countCurrentWeekShifts(akbar.id);
          const pClosingLoad =
            (prevClosingCount.get(putri.id) ?? 0) + pStats.closing - pStats.morning;
          const aClosingLoad =
            (prevClosingCount.get(akbar.id) ?? 0) + aStats.closing - aStats.morning;

          const morningEmp = pClosingLoad >= aClosingLoad ? putri : akbar;
          const closingEmp = morningEmp.id === putri.id ? akbar : putri;

          const morningShift = canPlaceMorning(morningEmp.id, d) ? "P" : "M";
          const closingShift = canPlaceClosing(closingEmp.id, d) ? "S" : "M";

          placeCell(morningEmp.id, date, morningShift);
          placeCell(closingEmp.id, date, closingShift);
        }
      }
    }
  } else if (putri || akbar) {
    const soloSpv = (putri ?? akbar)!;
    for (let d = 0; d < dates.length; d++) {
      if (isCellAvailable(soloSpv.id, dates[d])) {
        placeCell(soloSpv.id, dates[d], "M");
      }
    }
  }

  // --------------------------------------------------------------------------
  // TAHAP 4: Distribusi Shift Sisa (Per Sub-Jobdesk & Divisi) + Min 2 GUIDE
  // --------------------------------------------------------------------------

  // 4A: Default shift employees (e.g. Security ANDI -> 'FULL')
  for (const emp of activeEmployees) {
    if (emp.isBackup) continue;
    const defShift = (emp.defaultShift ?? "").trim();
    if (!defShift) continue;

    for (const date of dates) {
      if (isCellAvailable(emp.id, date)) {
        placeCell(emp.id, date, defShift);
      }
    }
  }

  // Helper to pick best balanced shift ['P', 'M', 'S'] balancing sub-jobdesk & division
  function pickBalancedShift(
    employeeId: string,
    dayIdx: number,
    divCounts: { P: number; M: number; S: number },
    jobCounts?: { P: number; M: number; S: number }
  ): "P" | "M" | "S" {
    const safeCandidates: ("P" | "M" | "S")[] = [];
    if (canPlaceMorning(employeeId, dayIdx)) safeCandidates.push("P");
    safeCandidates.push("M");
    if (canPlaceClosing(employeeId, dayIdx)) safeCandidates.push("S");

    const stats = countCurrentWeekShifts(employeeId);
    const closingPressure =
      (prevClosingCount.get(employeeId) ?? 0) + stats.closing - stats.morning;
    const prevCode = dayIdx > 0 ? getCellCode(employeeId, dates[dayIdx - 1]) : "";

    let bestShift: "P" | "M" | "S" = safeCandidates[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of safeCandidates) {
      const jobWeight = jobCounts ? jobCounts[candidate] * 14 : 0;
      let score = jobWeight + divCounts[candidate] * 4;

      // Prioritize P/M for employees who had more S previously
      if (candidate === "S" && closingPressure > 0) {
        score += closingPressure * 3;
      } else if ((candidate === "P" || candidate === "M") && closingPressure > 0) {
        score -= Math.min(closingPressure, 3);
      }

      if (prevCode === candidate) {
        score += 0.5;
      }

      if (score < bestScore) {
        bestScore = score;
        bestShift = candidate;
      }
    }

    return bestShift;
  }

  function getDivisionDayShiftCounts(divisionName: string, date: string) {
    const counts = { P: 0, M: 0, S: 0 };
    const normalizedDiv = normalizeCode(divisionName);
    for (const emp of activeEmployees) {
      if (normalizeCode(emp.divisionName) !== normalizedDiv) continue;
      const code = getCellCode(emp.id, date);
      if (!isWorkingShift(code)) continue;
      if (isMorningShift(code)) counts.P += 1;
      else if (code === "M") counts.M += 1;
      else if (isClosingShift(code) || code === "MOD") counts.S += 1;
    }
    return counts;
  }

  function getSubGroupKey(employee: ScheduleEmployee): string {
    const job = normalizeCode(employee.jobdesk);
    if (job === "TEAM LEAD TEKNIKAL" || job === "TEKNIKAL") {
      return "TEKNIKAL_POOL";
    }
    return job;
  }

  function getSubGroupDayShiftCounts(
    divisionName: string,
    subGroupKey: string,
    date: string
  ) {
    const counts = { P: 0, M: 0, S: 0 };
    const normalizedDiv = normalizeCode(divisionName);
    for (const emp of activeEmployees) {
      if (normalizeCode(emp.divisionName) !== normalizedDiv) continue;
      if (getSubGroupKey(emp) !== subGroupKey) continue;
      const code = getCellCode(emp.id, date);
      if (!isWorkingShift(code)) continue;
      if (isMorningShift(code)) counts.P += 1;
      else if (code === "M") counts.M += 1;
      else if (isClosingShift(code) || code === "MOD") counts.S += 1;
    }
    return counts;
  }

  // 4B: Fill GUIDE division and ensure >= 2 active Guide staff daily
  const guideEmployees = regularSchedulable
    .filter((emp) => normalizeCode(emp.divisionName) === "GUIDE")
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const cashierEmployees = regularSchedulable
    .filter((emp) => isGuideCoverEligible(emp))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  for (let d = 0; d < dates.length; d++) {
    const date = dates[d];
    const guideCounts = getDivisionDayShiftCounts("GUIDE", date);

    const emptyGuides = guideEmployees
      .filter((emp) => isCellAvailable(emp.id, date))
      .sort((a, b) => {
        const aLoad =
          (prevClosingCount.get(a.id) ?? 0) +
          countCurrentWeekShifts(a.id).closing -
          countCurrentWeekShifts(a.id).morning;
        const bLoad =
          (prevClosingCount.get(b.id) ?? 0) +
          countCurrentWeekShifts(b.id).closing -
          countCurrentWeekShifts(b.id).morning;
        return bLoad - aLoad;
      });

    for (const guide of emptyGuides) {
      const chosen = pickBalancedShift(guide.id, d, guideCounts);
      if (placeCell(guide.id, date, chosen)) {
        guideCounts[chosen] += 1;
      }
    }

    // Count active Guide personnel at home branch
    let activeGuideCount = 0;
    for (const emp of activeEmployees) {
      const entry = workingMap.get(entryKey(emp.id, date));
      if (!entry) continue;
      const code = normalizeCode(entry.shiftCode);
      const branch = normalizeCode(entry.branchCode || normalizedHome);
      if (!isWorkingShift(code) || branch !== normalizedHome) continue;

      if (
        normalizeCode(emp.divisionName) === "GUIDE" ||
        (isGuideCoverEligible(emp) && code === "P (GUIDE)")
      ) {
        activeGuideCount += 1;
      }
    }

    if (activeGuideCount < 2) {
      const eligibleCashiers = cashierEmployees
        .filter(
          (c) =>
            isCellAvailable(c.id, date) && canPlaceMorning(c.id, d)
        )
        .sort((a, b) => {
          const aStats = countCurrentWeekShifts(a.id);
          const bStats = countCurrentWeekShifts(b.id);
          if (aStats.guideCross !== bStats.guideCross) {
            return aStats.guideCross - bStats.guideCross;
          }
          const aLoad = (prevClosingCount.get(a.id) ?? 0) + aStats.closing;
          const bLoad = (prevClosingCount.get(b.id) ?? 0) + bStats.closing;
          return bLoad - aLoad;
        });

      for (const cashier of eligibleCashiers) {
        if (activeGuideCount >= 2) break;
        if (placeCell(cashier.id, date, "P (Guide)")) {
          activeGuideCount += 1;
        }
      }

      // If still < 2, promote an auto-filled 'P' (created in Tahap 2 of this run) to 'P (Guide)'
      if (activeGuideCount < 2) {
        const promotableCashiers = cashierEmployees.filter((c) => {
          const key = entryKey(c.id, date);
          return (
            generatedEntryIndexByKey.has(key) &&
            getCellCode(c.id, date) === "P"
          );
        });
        for (const cashier of promotableCashiers) {
          if (activeGuideCount >= 2) break;
          if (upgradeGeneratedCell(cashier.id, date, "P (Guide)")) {
            activeGuideCount += 1;
          }
        }
      }
    }
  }

  // 4C: Fill all remaining empty cells balancing per sub-jobdesk & division
  const sortedDivisions = [...divisions].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );

  for (let d = 0; d < dates.length; d++) {
    const date = dates[d];

    for (const division of sortedDivisions) {
      const divName = normalizeCode(division.name);
      const divCounts = getDivisionDayShiftCounts(division.name, date);
      const jobCountsByKey = new Map<
        string,
        { P: number; M: number; S: number }
      >();

      const emptyMembers = regularSchedulable
        .filter(
          (emp) =>
            normalizeCode(emp.divisionName) === divName &&
            isCellAvailable(emp.id, date)
        )
        .sort((a, b) => {
          const jobCmp = getSubGroupKey(a).localeCompare(getSubGroupKey(b));
          if (jobCmp !== 0) return jobCmp;

          const aStats = countCurrentWeekShifts(a.id);
          const bStats = countCurrentWeekShifts(b.id);
          const aLoad =
            (prevClosingCount.get(a.id) ?? 0) +
            aStats.closing * 1.5 -
            aStats.morning;
          const bLoad =
            (prevClosingCount.get(b.id) ?? 0) +
            bStats.closing * 1.5 -
            bStats.morning;
          return bLoad - aLoad;
        });

      for (const emp of emptyMembers) {
        const jobKey = getSubGroupKey(emp);
        if (!jobCountsByKey.has(jobKey)) {
          jobCountsByKey.set(
            jobKey,
            getSubGroupDayShiftCounts(division.name, jobKey, date)
          );
        }
        const jobCounts = jobCountsByKey.get(jobKey)!;
        const chosen = pickBalancedShift(emp.id, d, divCounts, jobCounts);
        if (placeCell(emp.id, date, chosen)) {
          divCounts[chosen] += 1;
          jobCounts[chosen] += 1;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // TAHAP 5: Smart Rotasi BAKING (CAFE)
  // Prioritaskan bakingPriority = 1 (Commies/Mixologist) shift Pagi/Mid (hindari SPV & P Guide)
  // --------------------------------------------------------------------------
  const allEntries = Array.from(workingMap.values());
  const existingBakingByDate = new Map<string, string>();
  for (const task of existingDailyTasks) {
    if (normalizeCode(task.taskName) === "BAKING" && task.employeeId) {
      existingBakingByDate.set(task.taskDate, task.employeeId);
    }
  }

  const bakingCountTracker: Record<string, number> = { ...monthlyBakingCounts };
  const weeklyBakingCounts: Record<string, number> = {};
  for (const empId of existingBakingByDate.values()) {
    weeklyBakingCounts[empId] = (weeklyBakingCounts[empId] ?? 0) + 1;
  }

  function getBakingRolePriority(emp: ScheduleEmployee, date: string): number {
    const shift = getCellCode(emp.id, date);
    if (resolveSupervisorRole(emp) !== null) return 3;
    const dbPriority = resolveBakingPriority(emp);
    if (dbPriority === 1 && (shift === "P" || shift === "M" || shift === "HP")) {
      return 0;
    }
    if (
      dbPriority === 1 ||
      (dbPriority === 2 && shift !== "P (GUIDE)" && !isClosingShift(shift))
    ) {
      return 1;
    }
    return 2;
  }

  const newDailyTasks: GeneratedBakingTask[] = [];

  for (const date of dates) {
    if (existingBakingByDate.has(date)) continue;

    const availableCrew = getAvailableBakingCrew({
      targetDate: date,
      employees: activeEmployees,
      entries: allEntries,
      homeBranchCode: normalizedHome,
    });

    if (availableCrew.length === 0) continue;

    const sortedCandidates = [...availableCrew].sort((a, b) => {
      const aPriority = getBakingRolePriority(a, date);
      const bPriority = getBakingRolePriority(b, date);
      if (aPriority !== bPriority) return aPriority - bPriority;

      const aMonthly = bakingCountTracker[a.id] ?? 0;
      const bMonthly = bakingCountTracker[b.id] ?? 0;
      if (aMonthly !== bMonthly) return aMonthly - bMonthly;

      const aWeekly = weeklyBakingCounts[a.id] ?? 0;
      const bWeekly = weeklyBakingCounts[b.id] ?? 0;
      if (aWeekly !== bWeekly) return aWeekly - bWeekly;

      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });

    const picked = sortedCandidates[0];
    newDailyTasks.push({
      taskDate: date,
      taskName: "BAKING",
      employeeId: picked.id,
    });

    bakingCountTracker[picked.id] = (bakingCountTracker[picked.id] ?? 0) + 1;
    weeklyBakingCounts[picked.id] = (weeklyBakingCounts[picked.id] ?? 0) + 1;
  }

  return {
    newEntries,
    newDailyTasks,
    allEntries,
    stats: {
      filledCellsCount: newEntries.length,
      assignedOffCount,
      assignedBakingCount: newDailyTasks.length,
    },
  };
}
