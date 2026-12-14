import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyRestPatternAutoFill,
  calculateDailyHeadcount,
  generateWeeklyAutoFill,
  getAvailableBakingCrew,
  validateScheduleWarnings,
  type ScheduleEmployee,
  type ScheduleEntryInput,
} from "../schedule-engine";
import {
  formatIndonesianDateRange,
  formatIndonesianShortDate,
  getTodayWIBISO,
  getWeekDatesISO,
  isMondayISO,
} from "../date-utils";

const WEEK_START = "2026-12-07"; // Monday
const WEEK_DATES = getWeekDatesISO(WEEK_START); // 2026-12-07 .. 2026-12-13

const EMPLOYEES: ScheduleEmployee[] = [
  {
    id: "emp-caca",
    name: "CACA",
    jobdesk: "Cashier",
    divisionName: "CAFE",
    isBackup: false,
    isActive: true,
    defaultShift: null,
    sortOrder: 2,
  },
  {
    id: "emp-dimas",
    name: "DIMAS",
    jobdesk: "Commies",
    divisionName: "CAFE",
    isBackup: false,
    isActive: true,
    defaultShift: null,
    sortOrder: 5,
  },
  {
    id: "emp-backup-cafe",
    name: "(BACKUP)",
    jobdesk: "Backup Cafe",
    divisionName: "CAFE",
    isBackup: true,
    isActive: true,
    defaultShift: "X",
    sortOrder: 8,
  },
  {
    id: "emp-luluk",
    name: "LULUK",
    jobdesk: "Guide",
    divisionName: "GUIDE",
    isBackup: false,
    isActive: true,
    defaultShift: null,
    sortOrder: 1,
  },
  {
    id: "emp-ela",
    name: "ELA",
    jobdesk: "Guide",
    divisionName: "GUIDE",
    isBackup: false,
    isActive: true,
    defaultShift: null,
    sortOrder: 2,
  },
  {
    id: "emp-andi",
    name: "ANDI",
    jobdesk: "Security",
    divisionName: "TEKNIKAL & SECURITY",
    isBackup: false,
    isActive: true,
    defaultShift: "FULL",
    sortOrder: 4,
  },
];

describe("date-utils", () => {
  it("validates Mondays and formats Indonesian date ranges", () => {
    assert.equal(isMondayISO("2026-12-07"), true);
    assert.equal(isMondayISO("2026-12-08"), false);
    assert.equal(
      formatIndonesianDateRange("2026-12-07", "2026-12-13"),
      "7 – 13 Desember 2026"
    );
    assert.equal(
      formatIndonesianDateRange("2026-11-30", "2026-12-06"),
      "30 November – 6 Desember 2026"
    );
    assert.equal(
      formatIndonesianDateRange("2026-12-28", "2027-01-03"),
      "28 Desember 2026 – 3 Januari 2027"
    );
  });

  it("computes WIB dates across UTC midnight and formats short dates", () => {
    const utcEvening = new Date("2026-12-12T18:30:00Z"); // 2026-12-13 01:30 WIB
    assert.equal(getTodayWIBISO(utcEvening), "2026-12-13");
    assert.equal(formatIndonesianShortDate("2026-12-14"), "14 Des 2026");
  });
});

describe("applyRestPatternAutoFill", () => {
  it("fills D-1 with P and D+1 with HP/S on mid-week OFF when adjacent cells are empty", () => {
    const result = applyRestPatternAutoFill({
      employee: EMPLOYEES[0],
      targetDate: "2026-12-09", // Wednesday
      weekStartDate: WEEK_START,
      entries: [],
    });

    assert.equal(result.needsWeekendChoice, false);
    assert.deepEqual(result.instructions, [
      {
        employeeId: "emp-caca",
        shiftDate: "2026-12-08",
        shiftCode: "P",
        is_auto_filled: true,
      },
      {
        employeeId: "emp-caca",
        shiftDate: "2026-12-10",
        shiftCode: "HP/S",
        is_auto_filled: true,
      },
    ]);
  });

  it("checks previous Sunday when OFF is placed on Monday", () => {
    const alreadyP = applyRestPatternAutoFill({
      employee: EMPLOYEES[0],
      targetDate: "2026-12-07", // Monday
      weekStartDate: WEEK_START,
      entries: [],
      previousSundayEntry: {
        employeeId: "emp-caca",
        shiftDate: "2026-12-06",
        shiftCode: "P",
      },
    });
    assert.equal(alreadyP.previousSundayStatus, "ALREADY_P");
    assert.deepEqual(alreadyP.instructions, [
      {
        employeeId: "emp-caca",
        shiftDate: "2026-12-08",
        shiftCode: "HP/S",
        is_auto_filled: true,
      },
    ]);

    const needsReminder = applyRestPatternAutoFill({
      employee: EMPLOYEES[0],
      targetDate: "2026-12-07",
      weekStartDate: WEEK_START,
      entries: [],
      previousSundayEntry: {
        employeeId: "emp-caca",
        shiftDate: "2026-12-06",
        shiftCode: "S",
      },
    });
    assert.equal(needsReminder.previousSundayStatus, "NEEDS_P_REMINDER");
  });

  it("flags needsWeekendChoice without forcing HP/S when D+1 is Saturday", () => {
    const result = applyRestPatternAutoFill({
      employee: EMPLOYEES[0],
      targetDate: "2026-12-11", // Friday -> D+1 is Saturday
      weekStartDate: WEEK_START,
      entries: [],
    });

    assert.equal(result.needsWeekendChoice, true);
    assert.equal(result.weekendChoiceDate, "2026-12-12");
    assert.deepEqual(result.instructions, [
      {
        employeeId: "emp-caca",
        shiftDate: "2026-12-10",
        shiftCode: "P",
        is_auto_filled: true,
      },
    ]);
  });

  it("does not auto-fill for backup rows", () => {
    const result = applyRestPatternAutoFill({
      employee: EMPLOYEES[2],
      targetDate: "2026-12-09",
      weekStartDate: WEEK_START,
      entries: [],
    });
    assert.deepEqual(result.instructions, []);
    assert.equal(result.needsWeekendChoice, false);
  });
});

describe("calculateDailyHeadcount", () => {
  it("separates physical home-branch presence, BKO, OFF, and ignores X", () => {
    const entries: ScheduleEntryInput[] = [
      { employeeId: "emp-caca", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-07", shiftCode: "RYL", branchCode: "RYL" },
      { employeeId: "emp-backup-cafe", shiftDate: "2026-12-07", shiftCode: "X", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-07", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-ela", shiftDate: "2026-12-07", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-andi", shiftDate: "2026-12-07", shiftCode: "FULL", branchCode: "TSM" },
    ];

    const headcounts = calculateDailyHeadcount({
      dates: [WEEK_DATES[0]],
      employees: EMPLOYEES,
      entries,
      homeBranchCode: "TSM",
    });

    assert.deepEqual(headcounts[0], {
      date: "2026-12-07",
      totalMasuk: 4,
      totalOff: 1,
      physicalHomeCount: 3,
      bkoCount: 1,
    });
  });
});

describe("getAvailableBakingCrew", () => {
  it("returns only active non-backup CAFE employees working at home branch", () => {
    const entries: ScheduleEntryInput[] = [
      { employeeId: "emp-caca", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-07", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-backup-cafe", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
    ];

    const crew = getAvailableBakingCrew({
      targetDate: "2026-12-07",
      employees: EMPLOYEES,
      entries,
      homeBranchCode: "TSM",
    });

    assert.deepEqual(
      crew.map((c) => c.id),
      ["emp-caca"]
    );
  });
});

describe("validateScheduleWarnings", () => {
  it("detects GUIDE_UNDERSTAFFED, CLOPENING_RISK, and WEEKEND_OFF", () => {
    const entries: ScheduleEntryInput[] = [
      // Monday: Luluk S, Ela OFF -> Guide = 1 (<2)
      { employeeId: "emp-luluk", shiftDate: "2026-12-07", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-ela", shiftDate: "2026-12-07", shiftCode: "OFF", branchCode: "TSM" },
      // Tuesday: Luluk P (clopening S -> P), Ela HP/S, Caca P (Guide) -> Guide = 3 (>=2)
      { employeeId: "emp-luluk", shiftDate: "2026-12-08", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-ela", shiftDate: "2026-12-08", shiftCode: "HP/S", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-08", shiftCode: "P (Guide)", branchCode: "TSM" },
      // Friday: Dimas OFF (WEEKEND_OFF)
      { employeeId: "emp-dimas", shiftDate: "2026-12-11", shiftCode: "OFF", branchCode: "TSM" },
    ];

    const warnings = validateScheduleWarnings({
      dates: ["2026-12-07", "2026-12-08", "2026-12-11"],
      employees: EMPLOYEES,
      entries,
      homeBranchCode: "TSM",
    });

    assert.ok(
      warnings.some(
        (w) => w.type === "GUIDE_UNDERSTAFFED" && w.date === "2026-12-07"
      )
    );
    assert.ok(
      !warnings.some(
        (w) => w.type === "GUIDE_UNDERSTAFFED" && w.date === "2026-12-08"
      )
    );
    assert.ok(
      warnings.some(
        (w) =>
          w.type === "CLOPENING_RISK" &&
          w.date === "2026-12-08" &&
          w.employeeId === "emp-luluk"
      )
    );
    assert.ok(
      warnings.some(
        (w) =>
          w.type === "WEEKEND_OFF" &&
          w.date === "2026-12-11" &&
          w.employeeId === "emp-dimas"
      )
    );
  });

  it("detects cross-week STREAK_RISK >= 8 days and respects includeStreakWarnings toggle", () => {
    // Prev week: CACA worked Tue Dec 1 .. Sun Dec 6 (6 days)
    const prevWeekEntries: ScheduleEntryInput[] = [
      { employeeId: "emp-caca", shiftDate: "2026-11-30", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-02", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-03", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-04", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-05", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-06", shiftCode: "M", branchCode: "TSM" },
    ];

    // Current week: CACA works Mon Dec 7 & Tue Dec 8 (reaching 8 consecutive days), OFF Wed Dec 9
    const entries: ScheduleEntryInput[] = [
      { employeeId: "emp-caca", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-08", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-09", shiftCode: "OFF", branchCode: "TSM" },
    ];

    const warningsOn = validateScheduleWarnings({
      dates: WEEK_DATES,
      employees: EMPLOYEES,
      entries,
      previousWeekEntries: prevWeekEntries,
      includeStreakWarnings: true,
    });

    const streakWarn = warningsOn.find(
      (w) => w.type === "STREAK_RISK" && w.employeeId === "emp-caca"
    );
    assert.ok(streakWarn);
    assert.equal(streakWarn.date, "2026-12-08");
    assert.equal(streakWarn.meta?.streakDays, 8);
    assert.equal(streakWarn.meta?.streakStartDate, "2026-12-01");

    const warningsOff = validateScheduleWarnings({
      dates: WEEK_DATES,
      employees: EMPLOYEES,
      entries,
      previousWeekEntries: prevWeekEntries,
      includeStreakWarnings: false,
    });
    assert.ok(!warningsOff.some((w) => w.type === "STREAK_RISK"));
  });
});

describe("generateWeeklyAutoFill", () => {
  const DIVISIONS = [
    { id: "div-cafe", name: "CAFE", sortOrder: 1 },
    { id: "div-guide", name: "GUIDE", sortOrder: 2 },
    { id: "div-tek", name: "TEKNIKAL & SECURITY", sortOrder: 3 },
  ];

  const FULL_EMPLOYEES: ScheduleEmployee[] = [
    {
      id: "emp-putri",
      name: "PUTRI",
      jobdesk: "Supervisor",
      divisionName: "CAFE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 1,
    },
    {
      id: "emp-caca",
      name: "CACA",
      jobdesk: "Cashier",
      divisionName: "CAFE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 2,
    },
    {
      id: "emp-nazhwa",
      name: "NAZHWA",
      jobdesk: "Cashier",
      divisionName: "CAFE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 3,
    },
    {
      id: "emp-dimas",
      name: "DIMAS",
      jobdesk: "Commies",
      divisionName: "CAFE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 4,
    },
    {
      id: "emp-backup-cafe",
      name: "(BACKUP)",
      jobdesk: "Backup Cafe",
      divisionName: "CAFE",
      isBackup: true,
      isActive: true,
      defaultShift: "X",
      sortOrder: 5,
    },
    {
      id: "emp-luluk",
      name: "LULUK",
      jobdesk: "Guide",
      divisionName: "GUIDE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 1,
    },
    {
      id: "emp-ela",
      name: "ELA",
      jobdesk: "Guide",
      divisionName: "GUIDE",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 2,
    },
    {
      id: "emp-akbar",
      name: "AKBAR",
      jobdesk: "Supervisor",
      divisionName: "TEKNIKAL & SECURITY",
      isBackup: false,
      isActive: true,
      defaultShift: null,
      sortOrder: 1,
    },
    {
      id: "emp-andi",
      name: "ANDI",
      jobdesk: "Security",
      divisionName: "TEKNIKAL & SECURITY",
      isBackup: false,
      isActive: true,
      defaultShift: "FULL",
      sortOrder: 2,
    },
  ];

  it("fills only empty cells, respects existing entries, enforces supervisor pairing, anti-clopening, guide minimum, and baking rotation", () => {
    const existingEntries: ScheduleEntryInput[] = [
      // Manual / pre-approved entries that MUST NOT be overwritten
      { employeeId: "emp-putri", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-08", shiftCode: "OFF", branchCode: "TSM" }, // approved portal OFF on Tue -> Mon P, Wed HP/S
      { employeeId: "emp-dimas", shiftDate: "2026-12-10", shiftCode: "RYL", branchCode: "RYL" }, // BKO on Thu
      ...WEEK_DATES.map((date) => ({
        employeeId: "emp-andi",
        shiftDate: date,
        shiftCode: "FULL",
        branchCode: "TSM",
      })),
      ...WEEK_DATES.map((date) => ({
        employeeId: "emp-backup-cafe",
        shiftDate: date,
        shiftCode: "X",
        branchCode: "TSM",
      })),
    ];

    const previousWeekEntries: ScheduleEntryInput[] = [
      // Nazhwa had S on previous Sunday -> Monday MUST NOT be P or HP
      { employeeId: "emp-nazhwa", shiftDate: "2026-12-06", shiftCode: "S", branchCode: "TSM" },
      // Nazhwa was OFF on Monday last week -> Monday OFF rotation prefers Tue/Wed
      { employeeId: "emp-nazhwa", shiftDate: "2026-11-30", shiftCode: "OFF", branchCode: "TSM" },
      // Luluk was OFF on Monday last week
      { employeeId: "emp-luluk", shiftDate: "2026-11-30", shiftCode: "OFF", branchCode: "TSM" },
      // Ela was OFF on Tuesday last week
      { employeeId: "emp-ela", shiftDate: "2026-12-01", shiftCode: "OFF", branchCode: "TSM" },
    ];

    const result = generateWeeklyAutoFill({
      schedule: { startDate: WEEK_START, dates: WEEK_DATES },
      divisions: DIVISIONS,
      employees: FULL_EMPLOYEES,
      existingEntries,
      previousWeekEntries,
      existingDailyTasks: [
        { taskDate: "2026-12-07", taskName: "BAKING", employeeId: "emp-caca" }, // existing BAKING preserved
      ],
      monthlyBakingCounts: {
        "emp-caca": 5,
        "emp-nazhwa": 3,
        "emp-dimas": 0,
        "emp-putri": 4,
      },
      homeBranchCode: "TSM",
    });

    assert.ok(result.stats.filledCellsCount > 0);
    assert.equal(result.stats.assignedBakingCount, 6); // 7 days - 1 existing

    // All generated cells must have branchCode TSM & isAutoFilled true
    for (const cell of result.newEntries) {
      assert.equal(cell.branchCode, "TSM");
      assert.equal(cell.isAutoFilled, true);
    }

    // Existing entries preserved untouched
    const byKey = new Map(
      result.allEntries.map((e) => [`${e.employeeId}_${e.shiftDate}`, e])
    );
    assert.equal(byKey.get("emp-putri_2026-12-07")?.shiftCode, "P");
    assert.equal(byKey.get("emp-caca_2026-12-08")?.shiftCode, "OFF");
    assert.equal(byKey.get("emp-dimas_2026-12-10")?.shiftCode, "RYL");
    assert.equal(byKey.get("emp-dimas_2026-12-10")?.branchCode, "RYL");

    // Caca's P -> OFF -> HP/S locked (Tue OFF -> Mon P, Wed HP/S)
    assert.equal(byKey.get("emp-caca_2026-12-07")?.shiftCode, "P");
    assert.equal(byKey.get("emp-caca_2026-12-09")?.shiftCode, "HP/S");

    // Supervisor pairing on Monday: PUTRI=P -> AKBAR=S
    assert.equal(byKey.get("emp-akbar_2026-12-07")?.shiftCode, "S");

    // Nazhwa had S on prev Sunday -> Monday MUST NOT be P or HP
    const nazhwaMon = byKey.get("emp-nazhwa_2026-12-07")?.shiftCode;
    assert.ok(nazhwaMon !== "P" && nazhwaMon !== "HP" && nazhwaMon !== "P (Guide)");

    // Zero clopening warnings across the whole week (including Sunday -> Monday)
    const warnings = validateScheduleWarnings({
      dates: WEEK_DATES,
      employees: FULL_EMPLOYEES,
      entries: result.allEntries,
      homeBranchCode: "TSM",
      previousSundayEntries: previousWeekEntries.filter(
        (e) => e.shiftDate === "2026-12-06"
      ),
    });
    assert.equal(
      warnings.filter((w) => w.type === "CLOPENING_RISK").length,
      0
    );
    assert.equal(
      warnings.filter((w) => w.type === "GUIDE_UNDERSTAFFED").length,
      0
    );

    // Existing BAKING on Dec 7 preserved; Dimas (lowest monthly count = 0) gets prioritized on available days
    assert.equal(
      result.newDailyTasks.some((t) => t.taskDate === "2026-12-07"),
      false
    );
    assert.ok(
      result.newDailyTasks.some((t) => t.employeeId === "emp-dimas")
    );

    // Re-running on already filled grid returns 0 changes
    const rerun = generateWeeklyAutoFill({
      schedule: { startDate: WEEK_START, dates: WEEK_DATES },
      divisions: DIVISIONS,
      employees: FULL_EMPLOYEES,
      existingEntries: result.allEntries,
      previousWeekEntries,
      existingDailyTasks: [
        { taskDate: "2026-12-07", taskName: "BAKING", employeeId: "emp-caca" },
        ...result.newDailyTasks,
      ],
      monthlyBakingCounts: {},
      homeBranchCode: "TSM",
    });
    assert.equal(rerun.stats.filledCellsCount, 0);
    assert.equal(rerun.stats.assignedBakingCount, 0);
  });

  it("handles Lead/Support supervisor rules (AKBAR gets OFF even when PUTRI Mon-Thu filled, solo SPV gets M, never same shift, avoids >=8d streak, and detects HP/S clopening + SPV overlap)", () => {
    // Previous week: CACA had OFF Mon Nov 30 (6-day Tue-Sun streak -> chooses Tue Dec 8 OFF to avoid 8d streak)
    const prevWeekEntries: ScheduleEntryInput[] = [
      { employeeId: "emp-caca", shiftDate: "2026-11-30", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-02", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-03", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-04", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-05", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-06", shiftCode: "M", branchCode: "TSM" },
    ];

    // Existing: PUTRI has Mon-Wed filled manually & Thu OFF, Fri RYL; AKBAR empty
    const existingEntries: ScheduleEntryInput[] = [
      { employeeId: "emp-putri", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-putri", shiftDate: "2026-12-08", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-putri", shiftDate: "2026-12-09", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-putri", shiftDate: "2026-12-10", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-putri", shiftDate: "2026-12-11", shiftCode: "RYL", branchCode: "RYL" },
    ];

    const result = generateWeeklyAutoFill({
      schedule: { startDate: WEEK_START, dates: WEEK_DATES },
      divisions: DIVISIONS,
      employees: FULL_EMPLOYEES,
      existingEntries,
      previousWeekEntries: prevWeekEntries,
      monthlyBakingCounts: {},
      homeBranchCode: "TSM",
    });

    const byKey = new Map(
      result.allEntries.map((e) => [`${e.employeeId}_${e.shiftDate}`, e])
    );

    // 1. AKBAR still receives his weekly OFF on Mon-Thu even though PUTRI was filled Mon-Thu
    const akbarOffDays = WEEK_DATES.filter(
      (date) => byKey.get(`emp-akbar_${date}`)?.shiftCode === "OFF"
    );
    assert.equal(akbarOffDays.length, 1);

    // 2. When PUTRI is OFF (Thu Dec 10) or Luar Cabang (Fri Dec 11), AKBAR covers TSM with M (unless pattern lock filled recovery HP/S)
    assert.ok(
      ["M", "HP/S"].includes(byKey.get("emp-akbar_2026-12-10")?.shiftCode ?? "")
    );
    assert.equal(byKey.get("emp-akbar_2026-12-11")?.shiftCode, "M");

    // 3. CACA rotated +1 to Tue Dec 8 OFF (7-day stretch, NOT 8+ days on Wed/Thu)
    assert.equal(byKey.get("emp-caca_2026-12-08")?.shiftCode, "OFF");

    // 4. Zero SUPERVISOR_OVERLAP warnings generated by auto-fill
    const warnings = validateScheduleWarnings({
      dates: WEEK_DATES,
      employees: FULL_EMPLOYEES,
      entries: result.allEntries,
      previousWeekEntries: prevWeekEntries,
      homeBranchCode: "TSM",
    });
    assert.equal(
      warnings.filter((w) => w.type === "SUPERVISOR_OVERLAP").length,
      0
    );

    // 5. Manual HP/S -> P clopening and manual SPV same-shift overlap trigger warnings
    const manualWarnings = validateScheduleWarnings({
      dates: ["2026-12-07", "2026-12-08"],
      employees: FULL_EMPLOYEES,
      entries: [
        { employeeId: "emp-putri", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
        { employeeId: "emp-akbar", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
        { employeeId: "emp-caca", shiftDate: "2026-12-07", shiftCode: "HP/S", branchCode: "TSM" },
        { employeeId: "emp-caca", shiftDate: "2026-12-08", shiftCode: "P", branchCode: "TSM" },
      ],
      homeBranchCode: "TSM",
    });
    assert.ok(
      manualWarnings.some(
        (w) => w.type === "SUPERVISOR_OVERLAP" && w.date === "2026-12-07"
      )
    );
    assert.ok(
      manualWarnings.some(
        (w) =>
          w.type === "CLOPENING_RISK" &&
          w.date === "2026-12-08" &&
          w.employeeId === "emp-caca"
      )
    );
  });
});

describe("DB-driven jobdesk metadata in schedule engine (zero-hardcode)", () => {
  it("resolves LEAD/SUPPORT supervisor overlap and auto-fill pairing from supervisorRole regardless of employee name", () => {
    const divisions = [
      { id: "div-cafe", name: "CAFE", sortOrder: 1 },
      { id: "div-tek", name: "TEKNIKAL & SECURITY", sortOrder: 2 },
    ];
    const employees: ScheduleEmployee[] = [
      {
        id: "emp-budi",
        name: "BUDI",
        jobdesk: "Assistant Manager",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 1,
        supervisorRole: "LEAD",
        employmentType: "SUPERVISORY",
        canCoverGuide: false,
        bakingPriority: null,
      },
      {
        id: "emp-sari",
        name: "SARI",
        jobdesk: "Supervisor",
        divisionName: "TEKNIKAL & SECURITY",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 1,
        supervisorRole: "SUPPORT",
        employmentType: "SUPERVISORY",
        canCoverGuide: false,
        bakingPriority: null,
      },
    ];

    // Manual morning overlap on non-PUTRI/non-AKBAR supervisor names must trigger SUPERVISOR_OVERLAP
    const overlapWarnings = validateScheduleWarnings({
      dates: ["2026-12-07", "2026-12-08"],
      employees,
      entries: [
        {
          employeeId: "emp-budi",
          shiftDate: "2026-12-07",
          shiftCode: "P",
          branchCode: "TSM",
        },
        {
          employeeId: "emp-sari",
          shiftDate: "2026-12-07",
          shiftCode: "P",
          branchCode: "TSM",
        },
      ],
      homeBranchCode: "TSM",
    });
    assert.ok(
      overlapWarnings.some(
        (w) => w.type === "SUPERVISOR_OVERLAP" && w.date === "2026-12-07"
      )
    );

    // Hybrid Auto-Fill pairs BUDI (LEAD) & SARI (SUPPORT) without morning overlap and covers BUDI's OFF
    const autoResult = generateWeeklyAutoFill({
      schedule: { startDate: "2026-12-07", endDate: "2026-12-13" },
      divisions,
      employees,
      existingEntries: [
        {
          employeeId: "emp-budi",
          shiftDate: "2026-12-07",
          shiftCode: "P",
          branchCode: "TSM",
        },
        {
          employeeId: "emp-budi",
          shiftDate: "2026-12-08",
          shiftCode: "OFF",
          branchCode: "TSM",
        },
      ],
      previousWeekEntries: [],
      existingDailyTasks: [],
      monthlyBakingCounts: {},
      homeBranchCode: "TSM",
    });

    const sariDay1 = autoResult.allEntries.find(
      (e) => e.employeeId === "emp-sari" && e.shiftDate === "2026-12-07"
    );
    const sariDay2 = autoResult.allEntries.find(
      (e) => e.employeeId === "emp-sari" && e.shiftDate === "2026-12-08"
    );
    assert.ok(
      sariDay1 &&
        ["M", "S", "MOD"].includes(sariDay1.shiftCode.toUpperCase()) &&
        sariDay1.shiftCode.toUpperCase() !== "P"
    );
    assert.ok(sariDay2 && ["M", "P", "MOD"].includes(sariDay2.shiftCode.toUpperCase()));

    const generatedWarnings = validateScheduleWarnings({
      dates: [
        "2026-12-07",
        "2026-12-08",
        "2026-12-09",
        "2026-12-10",
        "2026-12-11",
        "2026-12-12",
        "2026-12-13",
      ],
      employees,
      entries: autoResult.allEntries,
      homeBranchCode: "TSM",
    });
    assert.equal(
      generatedWarnings.some((w) => w.type === "SUPERVISOR_OVERLAP"),
      false
    );
  });

  it("uses canCoverGuide and bakingPriority metadata instead of hardcoded jobdesk strings", () => {
    const divisions = [
      { id: "div-cafe", name: "CAFE", sortOrder: 1 },
      { id: "div-guide", name: "GUIDE", sortOrder: 2 },
    ];
    const employees: ScheduleEmployee[] = [
      {
        id: "emp-eko",
        name: "EKO",
        jobdesk: "Spec Beverage",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 1,
        supervisorRole: null,
        employmentType: "CREW",
        canCoverGuide: false,
        bakingPriority: 1,
      },
      {
        id: "emp-dina",
        name: "DINA",
        jobdesk: "Front Counter",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 2,
        supervisorRole: null,
        employmentType: "CREW",
        canCoverGuide: true,
        bakingPriority: 2,
      },
      {
        id: "emp-tina",
        name: "TINA",
        jobdesk: "Ticketing",
        divisionName: "GUIDE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 1,
        supervisorRole: null,
        employmentType: "CREW",
        canCoverGuide: true,
        bakingPriority: null,
      },
      {
        id: "emp-rani",
        name: "RANI",
        jobdesk: "Ticketing",
        divisionName: "GUIDE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 2,
        supervisorRole: null,
        employmentType: "CREW",
        canCoverGuide: true,
        bakingPriority: null,
      },
    ];

    const autoResult = generateWeeklyAutoFill({
      schedule: { startDate: "2026-12-07", endDate: "2026-12-13" },
      divisions,
      employees,
      existingEntries: [
        // Only TINA works on 2026-12-09 (RANI OFF) -> Guide needs 1 cover
        {
          employeeId: "emp-tina",
          shiftDate: "2026-12-09",
          shiftCode: "S",
          branchCode: "TSM",
        },
        {
          employeeId: "emp-rani",
          shiftDate: "2026-12-09",
          shiftCode: "OFF",
          branchCode: "TSM",
        },
        // Put both EKO & DINA on P on 2026-12-10 so bakingPriority decides who bakes
        {
          employeeId: "emp-eko",
          shiftDate: "2026-12-10",
          shiftCode: "P",
          branchCode: "TSM",
        },
        {
          employeeId: "emp-dina",
          shiftDate: "2026-12-10",
          shiftCode: "P",
          branchCode: "TSM",
        },
      ],
      previousWeekEntries: [],
      existingDailyTasks: [],
      monthlyBakingCounts: {
        "emp-eko": 2,
        "emp-dina": 0,
      },
      homeBranchCode: "TSM",
    });

    const dinaWed = autoResult.allEntries.find(
      (e) => e.employeeId === "emp-dina" && e.shiftDate === "2026-12-09"
    );
    const ekoWed = autoResult.allEntries.find(
      (e) => e.employeeId === "emp-eko" && e.shiftDate === "2026-12-09"
    );
    assert.equal(dinaWed?.shiftCode, "P (Guide)");
    assert.notEqual(ekoWed?.shiftCode, "P (Guide)");

    // Even with higher monthly count (2 vs 0), EKO (bakingPriority: 1) takes BAKING on 2026-12-10 over DINA (priority: 2)
    const thuBaking = autoResult.newDailyTasks.find(
      (t) => t.taskDate === "2026-12-10" && t.taskName === "BAKING"
    );
    assert.equal(thuBaking?.employeeId, "emp-eko");
  });
});
