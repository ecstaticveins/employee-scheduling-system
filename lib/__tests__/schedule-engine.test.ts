import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyRestPatternAutoFill,
  calculateDailyHeadcount,
  getAvailableBakingCrew,
  validateScheduleWarnings,
  type ScheduleEmployee,
  type ScheduleEntryInput,
} from "../schedule-engine";
import {
  formatIndonesianDateRange,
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
});
