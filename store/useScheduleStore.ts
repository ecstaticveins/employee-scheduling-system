import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { addDaysISO, getIndonesianDayName } from "@/lib/date-utils";
import {
  applyRestPatternAutoFill,
  generateWeeklyAutoFill,
  type GenerateWeeklyAutoFillResult,
  type ScheduleEmployee,
  type ScheduleEntryInput,
} from "@/lib/schedule-engine";
import type { Tables } from "@/types/database.types";

export type ScheduleRow = Tables<"schedules">;
export type DivisionRow = Tables<"divisions">;
export type JobdeskRow = Tables<"jobdesks">;
export type EmployeeRow = Omit<Tables<"employees">, "pin_code">;
export type BranchRow = Tables<"branches">;
export type ShiftEntryRow = Tables<"shift_entries">;
export type DailyTaskRow = Tables<"daily_tasks">;

export type SyncStatus = "IDLE" | "SAVING" | "SAVED" | "ERROR";

export interface StoreShiftEntry {
  schedule_id: string;
  employee_id: string;
  shift_date: string;
  shift_code: string;
  branch_code: string;
  is_auto_filled: boolean;
}

export interface StoreDailyTask {
  schedule_id: string;
  task_date: string;
  task_name: string;
  employee_id: string | null;
}

interface ScheduleHistorySnapshot {
  entries: Record<string, StoreShiftEntry>;
  dailyTasks: Record<string, StoreDailyTask>;
  prompts: AutoFillPrompt[];
}

const MAX_HISTORY_STEPS = 30;

export interface AutoFillPrompt {
  id: string;
  type: "WEEKEND_CHOICE" | "PREVIOUS_SUNDAY_REMINDER";
  employeeId: string;
  employeeName: string;
  offDate: string;
  targetDate?: string;
  previousSundayDate?: string;
  message: string;
}

export interface InitializeSchedulePayload {
  schedule: ScheduleRow;
  divisions: DivisionRow[];
  jobdesks?: JobdeskRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  entries: ShiftEntryRow[];
  dailyTasks: DailyTaskRow[];
  previousSundayEntries: ShiftEntryRow[];
  previousWeekEntries?: ShiftEntryRow[];
  monthlyBakingCounts?: Record<string, number>;
  hasPreviousSchedule: boolean;
}

interface ScheduleStoreState {
  schedule: ScheduleRow | null;
  divisions: DivisionRow[];
  jobdesks: JobdeskRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  homeBranchCode: string;
  entries: Record<string, StoreShiftEntry>;
  dailyTasks: Record<string, StoreDailyTask>;
  previousSundayEntries: Record<string, StoreShiftEntry>;
  previousWeekEntries: StoreShiftEntry[];
  monthlyBakingCounts: Record<string, number>;
  hasPreviousSchedule: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  streakWarningEnabled: boolean;
  prompts: AutoFillPrompt[];
  historyPast: ScheduleHistorySnapshot[];
  historyFuture: ScheduleHistorySnapshot[];

  initialize: (payload: InitializeSchedulePayload) => void;
  setScheduleStatus: (status: string) => void;
  setStreakWarningEnabled: (enabled: boolean) => void;
  toggleStreakWarning: () => void;
  setCellShift: (params: {
    employeeId: string;
    shiftDate: string;
    shiftCode: string;
    branchCode?: string;
    isAutoFilled?: boolean;
  }) => void;
  clearCellShift: (employeeId: string, shiftDate: string) => void;
  setBakingEmployee: (taskDate: string, employeeId: string | null) => void;
  runWeeklyAutoFill: () => Promise<GenerateWeeklyAutoFillResult["stats"]>;
  syncExternalEntries: (entries: StoreShiftEntry[]) => void;
  undo: () => boolean;
  redo: () => boolean;
  dismissPrompt: (promptId: string) => void;
  retrySync: () => Promise<void>;
}

export function entryMapKey(employeeId: string, shiftDate: string): string {
  return `${employeeId}_${shiftDate}`;
}

export function taskMapKey(taskDate: string, taskName = "BAKING"): string {
  return `${taskDate}_${taskName}`;
}

type PendingEntryMutation =
  | { type: "upsert"; entry: StoreShiftEntry }
  | {
      type: "delete";
      schedule_id: string;
      employee_id: string;
      shift_date: string;
    };

type PendingTaskMutation =
  | { type: "upsert"; task: StoreDailyTask }
  | {
      type: "delete";
      schedule_id: string;
      task_date: string;
      task_name: string;
    };

const DEBOUNCE_MS = 450;

const pendingEntryMutations = new Map<string, PendingEntryMutation>();
const pendingTaskMutations = new Map<string, PendingTaskMutation>();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let saveSequence = 0;

function clearScheduledSave() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function toEngineEmployees(
  employees: EmployeeRow[],
  divisions: DivisionRow[],
  jobdesks: JobdeskRow[] = []
): ScheduleEmployee[] {
  const divisionMap = new Map(divisions.map((div) => [div.id, div.name]));
  const jobdeskById = new Map(jobdesks.map((j) => [j.id, j]));
  const jobdeskByName = new Map(
    jobdesks.map((j) => [j.name.trim().toUpperCase(), j])
  );

  return employees.map((emp) => {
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
}

function toEngineEntries(
  entries: Record<string, StoreShiftEntry>
): ScheduleEntryInput[] {
  return Object.values(entries).map((entry) => ({
    employeeId: entry.employee_id,
    shiftDate: entry.shift_date,
    shiftCode: entry.shift_code,
    branchCode: entry.branch_code,
    isAutoFilled: entry.is_auto_filled,
  }));
}

function captureSnapshot(state: {
  entries: Record<string, StoreShiftEntry>;
  dailyTasks: Record<string, StoreDailyTask>;
  prompts: AutoFillPrompt[];
}): ScheduleHistorySnapshot {
  return {
    entries: { ...state.entries },
    dailyTasks: { ...state.dailyTasks },
    prompts: [...state.prompts],
  };
}

function pushHistorySnapshot(
  historyPast: ScheduleHistorySnapshot[],
  snapshot: ScheduleHistorySnapshot
): ScheduleHistorySnapshot[] {
  const next = [...historyPast, snapshot];
  return next.length > MAX_HISTORY_STEPS
    ? next.slice(next.length - MAX_HISTORY_STEPS)
    : next;
}

function entriesEqual(a?: StoreShiftEntry, b?: StoreShiftEntry): boolean {
  if (!a || !b) return a === b;
  return (
    a.shift_code === b.shift_code &&
    a.branch_code === b.branch_code &&
    a.is_auto_filled === b.is_auto_filled
  );
}

function queueSnapshotDiffMutations(
  scheduleId: string,
  fromSnap: ScheduleHistorySnapshot,
  toSnap: ScheduleHistorySnapshot
) {
  const allEntryKeys = new Set([
    ...Object.keys(fromSnap.entries),
    ...Object.keys(toSnap.entries),
  ]);

  for (const key of allEntryKeys) {
    const prevEntry = fromSnap.entries[key];
    const nextEntry = toSnap.entries[key];

    if (nextEntry && !entriesEqual(prevEntry, nextEntry)) {
      pendingEntryMutations.set(key, {
        type: "upsert",
        entry: nextEntry,
      });
    } else if (prevEntry && !nextEntry) {
      pendingEntryMutations.set(key, {
        type: "delete",
        schedule_id: scheduleId,
        employee_id: prevEntry.employee_id,
        shift_date: prevEntry.shift_date,
      });
    }
  }

  const allTaskKeys = new Set([
    ...Object.keys(fromSnap.dailyTasks),
    ...Object.keys(toSnap.dailyTasks),
  ]);

  for (const key of allTaskKeys) {
    const prevTask = fromSnap.dailyTasks[key];
    const nextTask = toSnap.dailyTasks[key];

    if (nextTask && prevTask?.employee_id !== nextTask.employee_id) {
      pendingTaskMutations.set(key, {
        type: "upsert",
        task: nextTask,
      });
    } else if (prevTask && !nextTask) {
      pendingTaskMutations.set(key, {
        type: "delete",
        schedule_id: scheduleId,
        task_date: prevTask.task_date,
        task_name: prevTask.task_name,
      });
    }
  }
}

export const useScheduleStore = create<ScheduleStoreState>((set, get) => {
  async function flushPendingSaves() {
    clearScheduledSave();

    if (pendingEntryMutations.size === 0 && pendingTaskMutations.size === 0) {
      return;
    }

    const batchSequence = ++saveSequence;
    const entrySnapshot = Array.from(pendingEntryMutations.entries());
    const taskSnapshot = Array.from(pendingTaskMutations.entries());

    pendingEntryMutations.clear();
    pendingTaskMutations.clear();

    set({ syncStatus: "SAVING", syncError: null });

    const supabase = createClient();
    const entriesToUpsert: StoreShiftEntry[] = [];
    const entriesToDelete: Extract<
      PendingEntryMutation,
      { type: "delete" }
    >[] = [];

    for (const [, mutation] of entrySnapshot) {
      if (mutation.type === "upsert") {
        entriesToUpsert.push(mutation.entry);
      } else {
        entriesToDelete.push(mutation);
      }
    }

    const tasksToUpsert: StoreDailyTask[] = [];
    const tasksToDelete: Extract<
      PendingTaskMutation,
      { type: "delete" }
    >[] = [];

    for (const [, mutation] of taskSnapshot) {
      if (mutation.type === "upsert") {
        tasksToUpsert.push(mutation.task);
      } else {
        tasksToDelete.push(mutation);
      }
    }

    try {
      const operations: PromiseLike<{ error: { message: string } | null }>[] =
        [];

      if (entriesToUpsert.length > 0) {
        operations.push(
          supabase.from("shift_entries").upsert(entriesToUpsert, {
            onConflict: "schedule_id,employee_id,shift_date",
          })
        );
      }

      for (const del of entriesToDelete) {
        operations.push(
          supabase
            .from("shift_entries")
            .delete()
            .eq("schedule_id", del.schedule_id)
            .eq("employee_id", del.employee_id)
            .eq("shift_date", del.shift_date)
        );
      }

      if (tasksToUpsert.length > 0) {
        operations.push(
          supabase.from("daily_tasks").upsert(tasksToUpsert, {
            onConflict: "schedule_id,task_date,task_name",
          })
        );
      }

      for (const del of tasksToDelete) {
        operations.push(
          supabase
            .from("daily_tasks")
            .delete()
            .eq("schedule_id", del.schedule_id)
            .eq("task_date", del.task_date)
            .eq("task_name", del.task_name)
        );
      }

      const results = await Promise.all(operations);
      const firstError = results.find((res) => res.error)?.error;

      if (firstError) {
        throw new Error(firstError.message);
      }

      // Only transition to SAVED if no newer mutations were queued mid-flight.
      if (
        pendingEntryMutations.size === 0 &&
        pendingTaskMutations.size === 0 &&
        saveSequence === batchSequence
      ) {
        set({ syncStatus: "SAVED", syncError: null });
      }
    } catch {
      // Re-queue failed items unless superseded by a newer mutation for the same key.
      for (const [key, mutation] of entrySnapshot) {
        if (!pendingEntryMutations.has(key)) {
          pendingEntryMutations.set(key, mutation);
        }
      }
      for (const [key, mutation] of taskSnapshot) {
        if (!pendingTaskMutations.has(key)) {
          pendingTaskMutations.set(key, mutation);
        }
      }

      set({
        syncStatus: "ERROR",
        syncError:
          "Gagal menyinkronkan perubahan ke Supabase. Periksa koneksi lalu coba lagi.",
      });
    }
  }

  function scheduleDebouncedSave() {
    clearScheduledSave();
    debounceTimer = setTimeout(() => {
      void flushPendingSaves();
    }, DEBOUNCE_MS);
  }

  function applyHistoryTransition(
    scheduleId: string,
    fromSnapshot: ScheduleHistorySnapshot,
    toSnapshot: ScheduleHistorySnapshot,
    nextPast: ScheduleHistorySnapshot[],
    nextFuture: ScheduleHistorySnapshot[]
  ): boolean {
    queueSnapshotDiffMutations(scheduleId, fromSnapshot, toSnapshot);

    set({
      entries: toSnapshot.entries,
      dailyTasks: toSnapshot.dailyTasks,
      prompts: toSnapshot.prompts,
      historyPast: nextPast,
      historyFuture: nextFuture,
      syncStatus: "SAVING",
      syncError: null,
    });

    scheduleDebouncedSave();
    return true;
  }

  return {
    schedule: null,
    divisions: [],
    jobdesks: [],
    employees: [],
    branches: [],
    homeBranchCode: "TSM",
    entries: {},
    dailyTasks: {},
    previousSundayEntries: {},
    previousWeekEntries: [],
    monthlyBakingCounts: {},
    hasPreviousSchedule: false,
    syncStatus: "IDLE",
    syncError: null,
    streakWarningEnabled: true,
    prompts: [],
    historyPast: [],
    historyFuture: [],

    setStreakWarningEnabled: (enabled) => {
      set({ streakWarningEnabled: enabled });
    },

    toggleStreakWarning: () => {
      const next = !get().streakWarningEnabled;
      set({ streakWarningEnabled: next });
      try {
        window.localStorage.setItem(
          "xxi_schedule_streak_warning_enabled",
          String(next)
        );
      } catch {
        // Ignore storage write errors in restricted browsers
      }
    },

    initialize: (payload) => {
      clearScheduledSave();
      pendingEntryMutations.clear();
      pendingTaskMutations.clear();

      const homeBranch =
        payload.branches.find((b) => b.is_home_branch)?.code ?? "TSM";

      const entriesRecord: Record<string, StoreShiftEntry> = {};
      for (const row of payload.entries) {
        entriesRecord[entryMapKey(row.employee_id, row.shift_date)] = {
          schedule_id: row.schedule_id,
          employee_id: row.employee_id,
          shift_date: row.shift_date,
          shift_code: row.shift_code,
          branch_code: row.branch_code,
          is_auto_filled: row.is_auto_filled,
        };
      }

      const tasksRecord: Record<string, StoreDailyTask> = {};
      for (const task of payload.dailyTasks) {
        tasksRecord[taskMapKey(task.task_date, task.task_name)] = {
          schedule_id: task.schedule_id,
          task_date: task.task_date,
          task_name: task.task_name,
          employee_id: task.employee_id,
        };
      }

      const prevSundayRecord: Record<string, StoreShiftEntry> = {};
      for (const row of payload.previousSundayEntries) {
        prevSundayRecord[row.employee_id] = {
          schedule_id: row.schedule_id,
          employee_id: row.employee_id,
          shift_date: row.shift_date,
          shift_code: row.shift_code,
          branch_code: row.branch_code,
          is_auto_filled: row.is_auto_filled,
        };
      }

      const prevWeekList: StoreShiftEntry[] = (
        payload.previousWeekEntries ?? payload.previousSundayEntries
      ).map((row) => ({
        schedule_id: row.schedule_id,
        employee_id: row.employee_id,
        shift_date: row.shift_date,
        shift_code: row.shift_code,
        branch_code: row.branch_code,
        is_auto_filled: row.is_auto_filled,
      }));

      set({
        schedule: payload.schedule,
        divisions: payload.divisions,
        jobdesks: payload.jobdesks ?? [],
        employees: payload.employees,
        branches: payload.branches,
        homeBranchCode: homeBranch,
        entries: entriesRecord,
        dailyTasks: tasksRecord,
        previousSundayEntries: prevSundayRecord,
        previousWeekEntries: prevWeekList,
        monthlyBakingCounts: payload.monthlyBakingCounts ?? {},
        hasPreviousSchedule: payload.hasPreviousSchedule,
        syncStatus: "IDLE",
        syncError: null,
        prompts: [],
        historyPast: [],
        historyFuture: [],
      });
    },

    setScheduleStatus: (status) => {
      set((state) => ({
        schedule: state.schedule ? { ...state.schedule, status } : null,
      }));
    },

    setCellShift: ({
      employeeId,
      shiftDate,
      shiftCode,
      branchCode,
      isAutoFilled = false,
    }) => {
      const trimmedCode = shiftCode.trim();
      if (!trimmedCode) {
        get().clearCellShift(employeeId, shiftDate);
        return;
      }

      const state = get();
      const schedule = state.schedule;
      if (!schedule || schedule.status === "APPROVED") return;

      const normalizedUpper = trimmedCode.toUpperCase();
      const resolvedBranch =
        normalizedUpper === "OFF" || normalizedUpper === "X"
          ? state.homeBranchCode
          : branchCode?.trim() || state.homeBranchCode;

      const targetKey = entryMapKey(employeeId, shiftDate);
      const existingEntry = state.entries[targetKey];
      if (
        existingEntry &&
        existingEntry.shift_code === trimmedCode &&
        existingEntry.branch_code === resolvedBranch &&
        existingEntry.is_auto_filled === isAutoFilled
      ) {
        return;
      }

      const historyPast = pushHistorySnapshot(
        state.historyPast,
        captureSnapshot(state)
      );

      const nextEntry: StoreShiftEntry = {
        schedule_id: schedule.id,
        employee_id: employeeId,
        shift_date: shiftDate,
        shift_code: trimmedCode,
        branch_code: resolvedBranch,
        is_auto_filled: isAutoFilled,
      };

      const nextEntries: Record<string, StoreShiftEntry> = {
        ...state.entries,
        [targetKey]: nextEntry,
      };

      pendingEntryMutations.set(targetKey, {
        type: "upsert",
        entry: nextEntry,
      });

      // Dismiss resolved weekend choice prompts for this cell or obsolete prompts for this OFF date
      let nextPrompts = state.prompts.filter(
        (prompt) =>
          !(
            prompt.employeeId === employeeId &&
            (prompt.targetDate === shiftDate ||
              (normalizedUpper !== "OFF" && prompt.offDate === shiftDate))
          )
      );

      // Trigger P -> OFF -> HP/S auto-fill when setting a regular employee to OFF
      if (normalizedUpper === "OFF") {
        const employee = state.employees.find((emp) => emp.id === employeeId);
        if (employee && !employee.is_backup) {
          const prevSundayRow = state.previousSundayEntries[employeeId];
          const prevSundayInput: ScheduleEntryInput | null | undefined =
            state.hasPreviousSchedule
              ? prevSundayRow
                ? {
                    employeeId: prevSundayRow.employee_id,
                    shiftDate: prevSundayRow.shift_date,
                    shiftCode: prevSundayRow.shift_code,
                    branchCode: prevSundayRow.branch_code,
                    isAutoFilled: prevSundayRow.is_auto_filled,
                  }
                : null
              : undefined;

          const autoFill = applyRestPatternAutoFill({
            employee: { id: employee.id, isBackup: employee.is_backup },
            targetDate: shiftDate,
            weekStartDate: schedule.start_date,
            weekEndDate: schedule.end_date,
            entries: toEngineEntries(nextEntries),
            previousSundayEntry: prevSundayInput,
          });

          for (const instruction of autoFill.instructions) {
            const autoEntry: StoreShiftEntry = {
              schedule_id: schedule.id,
              employee_id: instruction.employeeId,
              shift_date: instruction.shiftDate,
              shift_code: instruction.shiftCode,
              branch_code: state.homeBranchCode,
              is_auto_filled: true,
            };
            const key = entryMapKey(
              instruction.employeeId,
              instruction.shiftDate
            );
            nextEntries[key] = autoEntry;
            pendingEntryMutations.set(key, {
              type: "upsert",
              entry: autoEntry,
            });
          }

          if (autoFill.needsWeekendChoice && autoFill.weekendChoiceDate) {
            const choiceDate = autoFill.weekendChoiceDate;
            const promptId = `weekend_${employee.id}_${choiceDate}`;
            nextPrompts = nextPrompts.filter((p) => p.id !== promptId);
            nextPrompts.push({
              id: promptId,
              type: "WEEKEND_CHOICE",
              employeeId: employee.id,
              employeeName: employee.name,
              offDate: shiftDate,
              targetDate: choiceDate,
              message: `${employee.name} OFF hari ${getIndonesianDayName(shiftDate)}. Pilih shift masuk untuk akhir pekan (${getIndonesianDayName(choiceDate)}, ${choiceDate}):`,
            });
          }

          if (autoFill.previousSundayStatus === "NEEDS_P_REMINDER") {
            const prevSunDate = addDaysISO(schedule.start_date, -1);
            const prevCode = prevSundayRow?.shift_code?.trim();
            const promptId = `prev_sun_${employee.id}_${shiftDate}`;
            nextPrompts = nextPrompts.filter((p) => p.id !== promptId);
            nextPrompts.push({
              id: promptId,
              type: "PREVIOUS_SUNDAY_REMINDER",
              employeeId: employee.id,
              employeeName: employee.name,
              offDate: shiftDate,
              previousSundayDate: prevSunDate,
              message: `${employee.name} OFF pada hari Senin, tetapi hari Minggu sebelumnya (${prevSunDate}) tercatat "${prevCode || "kosong"}", bukan "P".`,
            });
          }
        }
      }

      set({
        entries: nextEntries,
        prompts: nextPrompts,
        historyPast,
        historyFuture: [],
        syncStatus: "SAVING",
        syncError: null,
      });

      scheduleDebouncedSave();
    },

    clearCellShift: (employeeId, shiftDate) => {
      const state = get();
      const schedule = state.schedule;
      if (!schedule || schedule.status === "APPROVED") return;

      const key = entryMapKey(employeeId, shiftDate);
      if (!state.entries[key]) return;

      const historyPast = pushHistorySnapshot(
        state.historyPast,
        captureSnapshot(state)
      );

      const nextEntries = { ...state.entries };
      delete nextEntries[key];

      const nextPrompts = state.prompts.filter(
        (prompt) =>
          !(
            prompt.employeeId === employeeId &&
            (prompt.offDate === shiftDate || prompt.targetDate === shiftDate)
          )
      );

      pendingEntryMutations.set(key, {
        type: "delete",
        schedule_id: schedule.id,
        employee_id: employeeId,
        shift_date: shiftDate,
      });

      set({
        entries: nextEntries,
        prompts: nextPrompts,
        historyPast,
        historyFuture: [],
        syncStatus: "SAVING",
        syncError: null,
      });

      scheduleDebouncedSave();
    },

    setBakingEmployee: (taskDate, employeeId) => {
      const state = get();
      const schedule = state.schedule;
      if (!schedule || schedule.status === "APPROVED") return;

      const taskName = "BAKING";
      const key = taskMapKey(taskDate, taskName);
      const nextEmployeeId = employeeId || null;
      const existingTask = state.dailyTasks[key];
      if ((existingTask?.employee_id ?? null) === nextEmployeeId) return;

      const historyPast = pushHistorySnapshot(
        state.historyPast,
        captureSnapshot(state)
      );

      const nextTasks = { ...state.dailyTasks };

      if (!nextEmployeeId) {
        delete nextTasks[key];
        pendingTaskMutations.set(key, {
          type: "delete",
          schedule_id: schedule.id,
          task_date: taskDate,
          task_name: taskName,
        });
      } else {
        const nextTask: StoreDailyTask = {
          schedule_id: schedule.id,
          task_date: taskDate,
          task_name: taskName,
          employee_id: nextEmployeeId,
        };
        nextTasks[key] = nextTask;
        pendingTaskMutations.set(key, {
          type: "upsert",
          task: nextTask,
        });
      }

      set({
        dailyTasks: nextTasks,
        historyPast,
        historyFuture: [],
        syncStatus: "SAVING",
        syncError: null,
      });

      scheduleDebouncedSave();
    },

    runWeeklyAutoFill: async () => {
      const state = get();
      const schedule = state.schedule;
      if (!schedule) {
        return {
          filledCellsCount: 0,
          assignedOffCount: 0,
          assignedBakingCount: 0,
        };
      }

      const result = generateWeeklyAutoFill({
        schedule: {
          startDate: schedule.start_date,
          endDate: schedule.end_date,
        },
        divisions: state.divisions.map((div) => ({
          id: div.id,
          name: div.name,
          sortOrder: div.sort_order,
        })),
        employees: toEngineEmployees(
          state.employees,
          state.divisions,
          state.jobdesks
        ),
        existingEntries: toEngineEntries(state.entries),
        previousWeekEntries: state.previousWeekEntries.map((entry) => ({
          employeeId: entry.employee_id,
          shiftDate: entry.shift_date,
          shiftCode: entry.shift_code,
          branchCode: entry.branch_code,
          isAutoFilled: entry.is_auto_filled,
        })),
        existingDailyTasks: Object.values(state.dailyTasks).map((task) => ({
          taskDate: task.task_date,
          taskName: task.task_name,
          employeeId: task.employee_id,
        })),
        monthlyBakingCounts: state.monthlyBakingCounts,
        homeBranchCode: state.homeBranchCode,
      });

      if (
        result.newEntries.length === 0 &&
        result.newDailyTasks.length === 0
      ) {
        return result.stats;
      }

      const historyPast = pushHistorySnapshot(
        state.historyPast,
        captureSnapshot(state)
      );

      const nextEntries = { ...state.entries };
      const filledKeys = new Set<string>();

      for (const cell of result.newEntries) {
        const key = entryMapKey(cell.employeeId, cell.shiftDate);
        const storeEntry: StoreShiftEntry = {
          schedule_id: schedule.id,
          employee_id: cell.employeeId,
          shift_date: cell.shiftDate,
          shift_code: cell.shiftCode,
          branch_code: cell.branchCode,
          is_auto_filled: true,
        };
        nextEntries[key] = storeEntry;
        filledKeys.add(key);
        pendingEntryMutations.set(key, {
          type: "upsert",
          entry: storeEntry,
        });
      }

      const nextTasks = { ...state.dailyTasks };
      for (const task of result.newDailyTasks) {
        const key = taskMapKey(task.taskDate, task.taskName);
        const storeTask: StoreDailyTask = {
          schedule_id: schedule.id,
          task_date: task.taskDate,
          task_name: task.taskName,
          employee_id: task.employeeId,
        };
        nextTasks[key] = storeTask;
        pendingTaskMutations.set(key, {
          type: "upsert",
          task: storeTask,
        });
      }

      const nextPrompts = state.prompts.filter((prompt) => {
        if (prompt.type === "WEEKEND_CHOICE" && prompt.targetDate) {
          return !filledKeys.has(
            entryMapKey(prompt.employeeId, prompt.targetDate)
          );
        }
        return true;
      });

      set({
        entries: nextEntries,
        dailyTasks: nextTasks,
        prompts: nextPrompts,
        historyPast,
        historyFuture: [],
        syncStatus: "SAVING",
        syncError: null,
      });

      await flushPendingSaves();
      return result.stats;
    },

    syncExternalEntries: (incomingEntries) => {
      const state = get();
      if (incomingEntries.length === 0) return;

      const nextEntries = { ...state.entries };
      const touchedKeys = new Set<string>();

      for (const item of incomingEntries) {
        const key = entryMapKey(item.employee_id, item.shift_date);
        nextEntries[key] = item;
        pendingEntryMutations.delete(key);
        touchedKeys.add(key);
      }

      const nextPrompts = state.prompts.filter(
        (prompt) =>
          !(
            prompt.targetDate &&
            touchedKeys.has(entryMapKey(prompt.employeeId, prompt.targetDate))
          )
      );

      set({
        entries: nextEntries,
        prompts: nextPrompts,
        historyPast: [],
        historyFuture: [],
      });
    },

    undo: () => {
      const state = get();
      if (
        !state.schedule ||
        state.schedule.status === "APPROVED" ||
        state.historyPast.length === 0
      ) {
        return false;
      }

      const targetSnapshot = state.historyPast[state.historyPast.length - 1];
      const nextPast = state.historyPast.slice(0, -1);
      const currentSnapshot = captureSnapshot(state);
      const nextFuture = [currentSnapshot, ...state.historyFuture].slice(
        0,
        MAX_HISTORY_STEPS
      );

      return applyHistoryTransition(
        state.schedule.id,
        currentSnapshot,
        targetSnapshot,
        nextPast,
        nextFuture
      );
    },

    redo: () => {
      const state = get();
      if (
        !state.schedule ||
        state.schedule.status === "APPROVED" ||
        state.historyFuture.length === 0
      ) {
        return false;
      }

      const targetSnapshot = state.historyFuture[0];
      const nextFuture = state.historyFuture.slice(1);
      const currentSnapshot = captureSnapshot(state);
      const nextPast = pushHistorySnapshot(state.historyPast, currentSnapshot);

      return applyHistoryTransition(
        state.schedule.id,
        currentSnapshot,
        targetSnapshot,
        nextPast,
        nextFuture
      );
    },

    dismissPrompt: (promptId) => {
      set((state) => ({
        prompts: state.prompts.filter((p) => p.id !== promptId),
      }));
    },

    retrySync: async () => {
      await flushPendingSaves();
    },
  };
});

export { toEngineEmployees, toEngineEntries };
