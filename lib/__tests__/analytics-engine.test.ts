import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeMonthlyAnalytics,
  getEstimatedShiftHours,
} from "../analytics-engine";
import {
  formatIndonesianMonthLabel,
  getMonthDateRange,
} from "../date-utils";
import type { ScheduleEmployee, ScheduleEntryInput } from "../schedule-engine";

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
    id: "emp-backup",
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
];

describe("month date utils", () => {
  it("computes calendar range and Indonesian month labels", () => {
    assert.deepEqual(getMonthDateRange("2026-12"), {
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      daysInMonth: 31,
    });
    assert.equal(formatIndonesianMonthLabel("2026-12"), "Desember 2026");
  });
});

describe("computeMonthlyAnalytics", () => {
  it("computes shift distribution, cross-week streak >= 6, clopening, BKO, weekend fairness, and BAKING rotation", () => {
    const entries: ScheduleEntryInput[] = [
      // CACA: 6 consecutive working days (Dec 4 Fri -> Dec 9 Wed) across Sunday/Monday boundary + clopening (Dec 6 HP/S -> Dec 7 P)
      { employeeId: "emp-caca", shiftDate: "2026-12-04", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-05", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-06", shiftCode: "HP/S", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-07", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-08", shiftCode: "S", branchCode: "RYL" },
      { employeeId: "emp-caca", shiftDate: "2026-12-09", shiftCode: "P (Guide)", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-10", shiftCode: "OFF", branchCode: "TSM" }, // Thursday OFF (not weekend)

      // DIMAS: 2 weekend OFFs (Fri Dec 4, Sun Dec 6) + clopening (Dec 7 S -> Dec 8 HP) + 1 BKO NGL
      { employeeId: "emp-dimas", shiftDate: "2026-12-04", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-05", shiftCode: "HP", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-06", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-07", shiftCode: "S", branchCode: "NGL" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-08", shiftCode: "HP", branchCode: "TSM" },

      // LULUK: 1 weekend OFF (Sat Dec 5)
      { employeeId: "emp-luluk", shiftDate: "2026-12-05", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-06", shiftCode: "S", branchCode: "TSM" },

      // Backup row should be excluded from analytics
      { employeeId: "emp-backup", shiftDate: "2026-12-05", shiftCode: "P", branchCode: "TSM" },

      // Out-of-month entry should be ignored
      { employeeId: "emp-caca", shiftDate: "2026-11-30", shiftCode: "S", branchCode: "TSM" },
    ];

    const report = computeMonthlyAnalytics({
      month: "2026-12",
      employees: EMPLOYEES,
      entries,
      dailyTasks: [
        { taskDate: "2026-12-04", taskName: "BAKING", employeeId: "emp-caca" },
        { taskDate: "2026-12-05", taskName: "BAKING", employeeId: "emp-caca" },
        { taskDate: "2026-12-07", taskName: "BAKING", employeeId: "emp-dimas" },
      ],
      homeBranchCode: "TSM",
    });

    assert.equal(report.employees.length, 3); // backup excluded

    const caca = report.employees.find((e) => e.employeeId === "emp-caca")!;
    assert.equal(caca.totalMasuk, 6);
    assert.equal(caca.totalOff, 1);
    assert.equal(caca.pagiCount, 3); // P + P + P (Guide)
    assert.equal(caca.midHpCount, 1); // M
    assert.equal(caca.closingCount, 2); // HP/S + S
    assert.equal(caca.bkoCount, 1);
    assert.equal(caca.weekendOffCount, 0);
    assert.equal(caca.clopeningCount, 2); // Dec 6 HP/S -> Dec 7 P, and Dec 8 S -> Dec 9 P (Guide)
    assert.equal(caca.maxWorkStreak, 6);
    assert.equal(caca.streakAttentionEvents, 0);
    assert.equal(caca.streakAlertEvents, 0); // 6 days is normal; >=8 triggers alert
    assert.equal(caca.fatigueStatus, "RAWAN_LELAH"); // due to clopeningCount = 2
    assert.equal(caca.weekendFairnessStatus, "BELOW_AVG");
    assert.equal(caca.shortShiftCount, 1); // HP/S
    assert.equal(caca.estimatedHours, 45.5); // 5*8 + 1*5.5
    assert.equal(caca.workloadFairnessStatus, "MINIM_HP");
    assert.ok(caca.fairnessScore > 0 && caca.fairnessScore < 100);

    const dimas = report.employees.find((e) => e.employeeId === "emp-dimas")!;
    assert.equal(dimas.weekendOffCount, 2);
    assert.equal(dimas.clopeningCount, 1); // Dec 7 S -> Dec 8 HP
    assert.equal(dimas.bkoCount, 1);
    assert.equal(dimas.weekendFairnessStatus, "ABOVE_AVG");
    assert.equal(dimas.shortShiftCount, 2); // 2x HP
    assert.equal(dimas.estimatedHours, 19); // 2*5.5 + 1*8
    assert.equal(dimas.workloadFairnessStatus, "TERLALU_BANYAK_HP");

    const luluk = report.employees.find((e) => e.employeeId === "emp-luluk")!;
    assert.equal(luluk.estimatedHours, 8);
    assert.equal(luluk.workloadFairnessStatus, "SEIMBANG");
    assert.equal(luluk.fairnessScore, 100);

    assert.equal(getEstimatedShiftHours("HP"), 5.5);
    assert.equal(getEstimatedShiftHours("FULL"), 12);
    assert.equal(getEstimatedShiftHours("OFF"), 0);

    assert.equal(report.summary.totalWorkingDays, 10);
    assert.equal(report.summary.totalOffDays, 4);
    assert.equal(report.summary.totalEstimatedHours, 72.5);
    assert.equal(report.summary.scheduledCrewCount, 3);
    assert.equal(report.summary.balancedFairnessCount, 1);
    assert.equal(report.summary.fairnessImbalanceCount, 2);
    assert.equal(report.summary.totalBkoDays, 2);
    assert.deepEqual(report.summary.bkoBreakdown, [
      { branchCode: "NGL", count: 1 },
      { branchCode: "RYL", count: 1 },
    ]);
    assert.equal(report.summary.totalClopeningAlerts, 3);
    assert.equal(report.summary.totalStreakAttentionEvents, 0);
    assert.equal(report.summary.totalStreakAlerts, 0);
    assert.equal(report.summary.totalFatigueAlerts, 3);
    assert.equal(report.summary.teamAverageWeekendOff, 1);
    assert.equal(report.summary.lowestWeekendOffCount, 0);
    assert.deepEqual(report.summary.lowestWeekendOffEmployees, [
      { id: "emp-caca", name: "CACA", count: 0 },
    ]);
    assert.equal(report.summary.totalWeekendOffInstances, 3);
    assert.equal(report.summary.totalSundayOffInstances, 1);
    assert.deepEqual(
      report.summary.weekendOffTakers.map((t) => ({
        name: t.name,
        total: t.totalWeekendOff,
        sun: t.sundayOffCount,
      })),
      [
        { name: "DIMAS", total: 2, sun: 1 },
        { name: "LULUK", total: 1, sun: 0 },
      ]
    );
    assert.deepEqual(caca.clopeningEvents, [
      {
        prevDate: "2026-12-06",
        prevShiftCode: "HP/S",
        date: "2026-12-07",
        shiftCode: "P",
      },
      {
        prevDate: "2026-12-08",
        prevShiftCode: "S",
        date: "2026-12-09",
        shiftCode: "P (Guide)",
      },
    ]);

    assert.deepEqual(report.bakingRotation, [
      { employeeId: "emp-caca", name: "CACA", jobdesk: "Cashier", count: 2 },
      { employeeId: "emp-dimas", name: "DIMAS", jobdesk: "Commies", count: 1 },
    ]);
    assert.equal(report.maxBakingCount, 2);
    assert.equal(report.totalBakingAssigned, 3);
  });

  it("detects cross-month clopening and 2-level work streaks (7d attention vs >=8d alert) across month boundary", () => {
    const entries: ScheduleEntryInput[] = [
      // CACA: worked Nov 27..30 (4 days, ending Nov 30 S), then Dec 1..4 (4 days) -> 8 consecutive days + clopening -> OFF Dec 5
      { employeeId: "emp-caca", shiftDate: "2026-11-27", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-11-28", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-11-29", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-11-30", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-02", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-03", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-04", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-05", shiftCode: "OFF", branchCode: "TSM" },

      // LULUK: 7 consecutive working days (Dec 1..7) -> Perlu Perhatian (1 attention, 0 Rawan Lelah alert)
      { employeeId: "emp-luluk", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-02", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-03", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-04", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-05", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-06", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-07", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-luluk", shiftDate: "2026-12-08", shiftCode: "OFF", branchCode: "TSM" },

      // DIMAS: worked Nov 24..30 (7 days in Nov), then rested Dec 1 OFF -> should NOT trigger December attention/alert
      { employeeId: "emp-dimas", shiftDate: "2026-11-24", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-25", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-26", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-27", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-28", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-29", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-11-30", shiftCode: "S", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-01", shiftCode: "OFF", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-02", shiftCode: "P", branchCode: "TSM" },
    ];

    const report = computeMonthlyAnalytics({
      month: "2026-12",
      employees: EMPLOYEES,
      entries,
      homeBranchCode: "TSM",
    });

    const caca = report.employees.find((e) => e.employeeId === "emp-caca")!;
    assert.equal(caca.totalMasuk, 4); // Only Dec 1..4
    assert.equal(caca.estimatedHours, 32); // Prior month excluded from hours
    assert.equal(caca.clopeningCount, 1); // Nov 30 S -> Dec 1 P
    assert.equal(caca.maxWorkStreak, 8); // Nov 27..Dec 4
    assert.equal(caca.streakAttentionEvents, 0);
    assert.equal(caca.streakAlertEvents, 1);
    assert.equal(caca.fatigueStatus, "RAWAN_LELAH");
    assert.equal(caca.hasFatigueAlert, true);
    assert.deepEqual(caca.workStreakEvents, [
      {
        startDate: "2026-11-27",
        endDate: "2026-12-04",
        days: 8,
        severity: "RAWAN_LELAH",
      },
    ]);
    assert.deepEqual(caca.clopeningEvents, [
      {
        prevDate: "2026-11-30",
        prevShiftCode: "S",
        date: "2026-12-01",
        shiftCode: "P",
      },
    ]);

    const luluk = report.employees.find((e) => e.employeeId === "emp-luluk")!;
    assert.equal(luluk.maxWorkStreak, 7);
    assert.equal(luluk.streakAttentionEvents, 1);
    assert.equal(luluk.streakAlertEvents, 0);
    assert.equal(luluk.fatigueStatus, "PERLU_PERHATIAN");
    assert.equal(luluk.hasFatigueAlert, false);
    assert.deepEqual(luluk.workStreakEvents, [
      {
        startDate: "2026-12-01",
        endDate: "2026-12-07",
        days: 7,
        severity: "PERLU_PERHATIAN",
      },
    ]);

    const dimas = report.employees.find((e) => e.employeeId === "emp-dimas")!;
    assert.equal(dimas.totalMasuk, 1); // Only Dec 2
    assert.equal(dimas.clopeningCount, 0);
    assert.equal(dimas.maxWorkStreak, 1);
    assert.equal(dimas.streakAttentionEvents, 0);
    assert.equal(dimas.streakAlertEvents, 0);
    assert.equal(dimas.fatigueStatus, "AMAN");
    assert.equal(dimas.hasFatigueAlert, false);

    assert.equal(report.summary.totalStreakAttentionEvents, 1);
    assert.equal(report.summary.totalStreakAlerts, 1);
    assert.equal(report.summary.totalFatigueAlerts, 2); // 1 clopening + 1 >=8d streak
  });
});

describe("Daily Worker exclusion from Fairness averages & penalties", () => {
  it("marks DAILY_WORKER employees as SEIMBANG (score 100) and excludes them from permanent crew division averages", () => {
    const employees: ScheduleEmployee[] = [
      {
        id: "emp-caca",
        name: "CACA",
        jobdesk: "Cashier",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 1,
        employmentType: "CREW",
      },
      {
        id: "emp-dimas",
        name: "DIMAS",
        jobdesk: "Commies",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 2,
        employmentType: "CREW",
      },
      {
        id: "emp-dw",
        name: "DONI",
        jobdesk: "Daily Worker",
        divisionName: "CAFE",
        isBackup: false,
        defaultShift: null,
        isActive: true,
        sortOrder: 3,
        employmentType: "DAILY_WORKER",
      },
    ];

    const entries: ScheduleEntryInput[] = [
      // CACA: 4 regular shifts (P, P, M, S) => 32j, 0 HP
      { employeeId: "emp-caca", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-02", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-03", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-caca", shiftDate: "2026-12-04", shiftCode: "S", branchCode: "TSM" },
      // DIMAS: identical 4 regular shifts => 32j, 0 HP
      { employeeId: "emp-dimas", shiftDate: "2026-12-01", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-02", shiftCode: "P", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-03", shiftCode: "M", branchCode: "TSM" },
      { employeeId: "emp-dimas", shiftDate: "2026-12-04", shiftCode: "S", branchCode: "TSM" },
      // DONI (Daily Worker): 1 short shift HP on weekend peak => 5.5j, 100% HP ratio
      { employeeId: "emp-dw", shiftDate: "2026-12-05", shiftCode: "HP", branchCode: "TSM" },
    ];

    const report = computeMonthlyAnalytics({
      month: "2026-12",
      employees,
      entries,
      dailyTasks: [],
      homeBranchCode: "TSM",
    });

    const doni = report.employees.find((e) => e.employeeId === "emp-dw")!;
    const caca = report.employees.find((e) => e.employeeId === "emp-caca")!;
    const dimas = report.employees.find((e) => e.employeeId === "emp-dimas")!;

    assert.equal(doni.isDailyWorker, true);
    assert.equal(doni.estimatedHours, 5.5);
    assert.equal(doni.fairnessScore, 100);
    assert.equal(doni.workloadFairnessStatus, "SEIMBANG");
    assert.equal(doni.hoursDiffFromDivisionAvg, 0);

    assert.equal(caca.isDailyWorker, false);
    assert.equal(caca.divisionAvgHours, 32);
    assert.equal(caca.hoursDiffFromDivisionAvg, 0);
    assert.equal(caca.fairnessScore, 100);
    assert.equal(caca.workloadFairnessStatus, "SEIMBANG");

    assert.equal(dimas.isDailyWorker, false);
    assert.equal(dimas.divisionAvgHours, 32);
    assert.equal(dimas.fairnessScore, 100);
    assert.equal(dimas.workloadFairnessStatus, "SEIMBANG");
  });
});
