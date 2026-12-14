"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Loader2,
  Redo2,
  RefreshCw,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import {
  getIndonesianDayName,
  getWeekDatesISO,
  parseISODateUTC,
} from "@/lib/date-utils";
import {
  calculateDailyHeadcount,
  getAvailableBakingCrew,
  validateScheduleWarnings,
} from "@/lib/schedule-engine";
import {
  entryMapKey,
  taskMapKey,
  toEngineEmployees,
  toEngineEntries,
  useScheduleStore,
  type BranchRow,
  type DailyTaskRow,
  type DivisionRow,
  type EmployeeRow,
  type ScheduleRow,
  type ShiftEntryRow,
} from "@/store/useScheduleStore";
import { ShiftBadge, ShiftLegend } from "@/components/schedule/ShiftBadge";
import {
  QuickPicker,
  type PickerAnchorRect,
} from "@/components/schedule/QuickPicker";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function formatShortDate(dateStr: string): string {
  const date = parseISODateUTC(dateStr);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
}

interface ScheduleMatrixProps {
  schedule: ScheduleRow;
  divisions: DivisionRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  initialEntries: ShiftEntryRow[];
  initialDailyTasks: DailyTaskRow[];
  previousSundayEntries: ShiftEntryRow[];
  previousWeekEntries?: ShiftEntryRow[];
  monthlyBakingCounts?: Record<string, number>;
  hasPreviousSchedule: boolean;
}

export function ScheduleMatrix({
  schedule,
  divisions,
  employees,
  branches,
  initialEntries,
  initialDailyTasks,
  previousSundayEntries,
  previousWeekEntries,
  monthlyBakingCounts,
  hasPreviousSchedule,
}: ScheduleMatrixProps) {
  const storeSchedule = useScheduleStore((s) => s.schedule);
  const storeDivisions = useScheduleStore((s) => s.divisions);
  const storeEmployees = useScheduleStore((s) => s.employees);
  const storeBranches = useScheduleStore((s) => s.branches);
  const homeBranchCode = useScheduleStore((s) => s.homeBranchCode);
  const entries = useScheduleStore((s) => s.entries);
  const dailyTasks = useScheduleStore((s) => s.dailyTasks);
  const storePrevSundayEntries = useScheduleStore(
    (s) => s.previousSundayEntries
  );
  const storePrevWeekEntries = useScheduleStore((s) => s.previousWeekEntries);
  const syncStatus = useScheduleStore((s) => s.syncStatus);
  const syncError = useScheduleStore((s) => s.syncError);
  const streakWarningEnabled = useScheduleStore((s) => s.streakWarningEnabled);
  const prompts = useScheduleStore((s) => s.prompts);
  const canUndo = useScheduleStore((s) => s.historyPast.length > 0);
  const canRedo = useScheduleStore((s) => s.historyFuture.length > 0);

  const initialize = useScheduleStore((s) => s.initialize);
  const setCellShift = useScheduleStore((s) => s.setCellShift);
  const clearCellShift = useScheduleStore((s) => s.clearCellShift);
  const setBakingEmployee = useScheduleStore((s) => s.setBakingEmployee);
  const undo = useScheduleStore((s) => s.undo);
  const redo = useScheduleStore((s) => s.redo);
  const dismissPrompt = useScheduleStore((s) => s.dismissPrompt);
  const retrySync = useScheduleStore((s) => s.retrySync);

  const serverSnapshotSignature = useMemo(() => {
    const entrySig = initialEntries
      .map(
        (e) =>
          `${e.employee_id}:${e.shift_date}:${e.shift_code}:${e.branch_code}:${e.is_auto_filled ? 1 : 0}`
      )
      .sort()
      .join("|");
    const taskSig = initialDailyTasks
      .map((t) => `${t.task_date}:${t.task_name}:${t.employee_id ?? ""}`)
      .sort()
      .join("|");
    return `${schedule.id}::${entrySig}::${taskSig}`;
  }, [schedule.id, initialEntries, initialDailyTasks]);

  useEffect(() => {
    initialize({
      schedule,
      divisions,
      employees,
      branches,
      entries: initialEntries,
      dailyTasks: initialDailyTasks,
      previousSundayEntries,
      previousWeekEntries,
      monthlyBakingCounts,
      hasPreviousSchedule,
    });
  }, [
    serverSnapshotSignature,
    initialize,
    schedule,
    divisions,
    employees,
    branches,
    initialEntries,
    initialDailyTasks,
    previousSundayEntries,
    previousWeekEntries,
    monthlyBakingCounts,
    hasPreviousSchedule,
  ]);

  const activeDivisions =
    storeDivisions.length > 0 ? storeDivisions : divisions;
  const activeEmployees = useMemo(
    () =>
      (storeEmployees.length > 0 ? storeEmployees : employees).filter(
        (emp) => emp.is_active
      ),
    [storeEmployees, employees]
  );
  const activeBranches = useMemo(
    () =>
      (storeBranches.length > 0 ? storeBranches : branches).filter(
        (branch) => branch.is_active
      ),
    [storeBranches, branches]
  );

  const activeStartDate = storeSchedule?.start_date ?? schedule.start_date;
  const isReadOnly = (storeSchedule?.status ?? schedule.status) === "APPROVED";
  const weekDates = useMemo(
    () => getWeekDatesISO(activeStartDate),
    [activeStartDate]
  );

  const groupedDivisions = useMemo(() => {
    const sortedDivs = [...activeDivisions].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    return sortedDivs
      .map((division) => ({
        division,
        members: activeEmployees
          .filter((emp) => emp.division_id === division.id)
          .sort((a, b) => a.sort_order - b.sort_order),
      }))
      .filter((group) => group.members.length > 0);
  }, [activeDivisions, activeEmployees]);

  const orderedEmployees = useMemo(
    () => groupedDivisions.flatMap((group) => group.members),
    [groupedDivisions]
  );

  const employeeRowIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    orderedEmployees.forEach((emp, idx) => map.set(emp.id, idx));
    return map;
  }, [orderedEmployees]);

  const employeeByIdMap = useMemo(
    () => new Map(activeEmployees.map((emp) => [emp.id, emp])),
    [activeEmployees]
  );

  const engineEmployees = useMemo(
    () => toEngineEmployees(activeEmployees, activeDivisions),
    [activeEmployees, activeDivisions]
  );

  const engineEntries = useMemo(() => toEngineEntries(entries), [entries]);

  const enginePrevSundayEntries = useMemo(
    () => toEngineEntries(storePrevSundayEntries),
    [storePrevSundayEntries]
  );

  const enginePrevWeekEntries = useMemo(() => {
    const source =
      storeSchedule?.id === schedule.id
        ? storePrevWeekEntries
        : (previousWeekEntries ?? []);
    return source.map((entry) => ({
      employeeId: entry.employee_id,
      shiftDate: entry.shift_date,
      shiftCode: entry.shift_code,
      branchCode: entry.branch_code,
      isAutoFilled: entry.is_auto_filled,
    }));
  }, [storeSchedule?.id, schedule.id, storePrevWeekEntries, previousWeekEntries]);

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const floatingScrollRef = useRef<HTMLDivElement>(null);
  const theadRowRef = useRef<HTMLTableRowElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const isSyncingHorizontalRef = useRef(false);

  const [stickyTopOffset, setStickyTopOffset] = useState(56);
  const [showFloatingHeader, setShowFloatingHeader] = useState(false);
  const [colWidths, setColWidths] = useState<number[]>([]);

  useEffect(() => {
    const rowEl = theadRowRef.current;
    if (!rowEl) return;

    const measureColumns = () => {
      const widths = Array.from(rowEl.children).map((cell) =>
        cell.getBoundingClientRect().width
      );
      if (widths.length > 0) {
        setColWidths(widths);
      }
    };

    measureColumns();
    const observer = new ResizeObserver(measureColumns);
    observer.observe(rowEl);
    Array.from(rowEl.children).forEach((cell) => observer.observe(cell));
    window.addEventListener("resize", measureColumns);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureColumns);
    };
  }, [weekDates.length, orderedEmployees.length]);

  useEffect(() => {
    let rafId = 0;

    const updateStickyState = () => {
      rafId = 0;
      const headerEl = document.querySelector("header");
      const topOffset = headerEl
        ? Math.round(headerEl.getBoundingClientRect().height)
        : 56;
      setStickyTopOffset((prev) => (prev === topOffset ? prev : topOffset));

      const theadEl = theadRowRef.current;
      const tbodyEl = tbodyRef.current;
      if (!theadEl || !tbodyEl) return;

      const theadRect = theadEl.getBoundingClientRect();
      const tbodyRect = tbodyEl.getBoundingClientRect();

      const shouldShow =
        theadRect.top < topOffset &&
        tbodyRect.bottom > topOffset + theadRect.height;

      setShowFloatingHeader((prev) =>
        prev === shouldShow ? prev : shouldShow
      );
    };

    const handleViewportChange = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateStickyState);
    };

    updateStickyState();
    window.addEventListener("scroll", handleViewportChange, {
      passive: true,
    });
    window.addEventListener("resize", handleViewportChange);

    const headerEl = document.querySelector("header");
    const headerObserver = headerEl
      ? new ResizeObserver(handleViewportChange)
      : null;
    if (headerEl && headerObserver) {
      headerObserver.observe(headerEl);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", handleViewportChange);
      window.removeEventListener("resize", handleViewportChange);
      headerObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (
      showFloatingHeader &&
      floatingScrollRef.current &&
      tableScrollRef.current
    ) {
      floatingScrollRef.current.scrollLeft = tableScrollRef.current.scrollLeft;
    }
  }, [showFloatingHeader]);

  function handleTableHorizontalScroll() {
    if (isSyncingHorizontalRef.current) return;
    const source = tableScrollRef.current;
    const target = floatingScrollRef.current;
    if (!source || !target) return;
    isSyncingHorizontalRef.current = true;
    target.scrollLeft = source.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingHorizontalRef.current = false;
    });
  }

  function handleFloatingHeaderScroll() {
    if (isSyncingHorizontalRef.current) return;
    const source = floatingScrollRef.current;
    const target = tableScrollRef.current;
    if (!source || !target) return;
    isSyncingHorizontalRef.current = true;
    target.scrollLeft = source.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingHorizontalRef.current = false;
    });
  }

  const dailyHeadcounts = useMemo(
    () =>
      calculateDailyHeadcount({
        dates: weekDates,
        employees: engineEmployees,
        entries: engineEntries,
        homeBranchCode,
      }),
    [weekDates, engineEmployees, engineEntries, homeBranchCode]
  );

  const warnings = useMemo(
    () =>
      validateScheduleWarnings({
        dates: weekDates,
        employees: engineEmployees,
        entries: engineEntries,
        homeBranchCode,
        previousSundayEntries: enginePrevSundayEntries,
        previousWeekEntries: enginePrevWeekEntries,
        includeStreakWarnings: streakWarningEnabled,
      }),
    [
      weekDates,
      engineEmployees,
      engineEntries,
      homeBranchCode,
      enginePrevSundayEntries,
      enginePrevWeekEntries,
      streakWarningEnabled,
    ]
  );

  const [warningsExpanded, setWarningsExpanded] = useState(false);
  const [focusedCoord, setFocusedCoord] = useState<{
    rowIdx: number;
    colIdx: number;
  } | null>(null);
  const [pickerState, setPickerState] = useState<{
    employee: EmployeeRow;
    shiftDate: string;
    rowIdx: number;
    colIdx: number;
    anchorRect: PickerAnchorRect | null;
  } | null>(null);

  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  function registerCellRef(
    rowIdx: number,
    colIdx: number,
    el: HTMLButtonElement | null
  ) {
    const key = `${rowIdx}_${colIdx}`;
    if (el) {
      cellRefs.current.set(key, el);
    } else {
      cellRefs.current.delete(key);
    }
  }

  function focusCell(rowIdx: number, colIdx: number) {
    const boundedRow = Math.max(
      0,
      Math.min(orderedEmployees.length - 1, rowIdx)
    );
    const boundedCol = Math.max(0, Math.min(weekDates.length - 1, colIdx));
    const el = cellRefs.current.get(`${boundedRow}_${boundedCol}`);
    if (el) {
      el.focus();
      setFocusedCoord({ rowIdx: boundedRow, colIdx: boundedCol });
    }
  }

  function openPickerForCell(
    employee: EmployeeRow,
    shiftDate: string,
    rowIdx: number,
    colIdx: number,
    buttonEl: HTMLButtonElement | null
  ) {
    setFocusedCoord({ rowIdx, colIdx });
    if (isReadOnly) return;
    const rect = buttonEl?.getBoundingClientRect();
    setPickerState({
      employee,
      shiftDate,
      rowIdx,
      colIdx,
      anchorRect: rect
        ? {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
          }
        : null,
    });
  }

  function handleCellKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    employee: EmployeeRow,
    shiftDate: string,
    rowIdx: number,
    colIdx: number
  ) {
    if (pickerState) return;

    switch (event.key) {
      case "ArrowUp":
        event.preventDefault();
        focusCell(rowIdx - 1, colIdx);
        return;
      case "ArrowDown":
        event.preventDefault();
        focusCell(rowIdx + 1, colIdx);
        return;
      case "ArrowLeft":
        event.preventDefault();
        focusCell(rowIdx, colIdx - 1);
        return;
      case "ArrowRight":
        event.preventDefault();
        focusCell(rowIdx, colIdx + 1);
        return;
      case "Backspace":
      case "Delete":
        event.preventDefault();
        if (!isReadOnly) clearCellShift(employee.id, shiftDate);
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!isReadOnly) {
          openPickerForCell(
            employee,
            shiftDate,
            rowIdx,
            colIdx,
            event.currentTarget
          );
        }
        return;
    }

    if (isReadOnly) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const upper = event.key.toUpperCase();
    if (upper === "P") {
      event.preventDefault();
      setCellShift({ employeeId: employee.id, shiftDate, shiftCode: "P" });
    } else if (upper === "M") {
      event.preventDefault();
      setCellShift({ employeeId: employee.id, shiftDate, shiftCode: "M" });
    } else if (upper === "S") {
      event.preventDefault();
      setCellShift({ employeeId: employee.id, shiftDate, shiftCode: "S" });
    } else if (upper === "O") {
      event.preventDefault();
      setCellShift({ employeeId: employee.id, shiftDate, shiftCode: "OFF" });
    } else if (upper === "X") {
      event.preventDefault();
      setCellShift({ employeeId: employee.id, shiftDate, shiftCode: "X" });
    }
  }

  const pickerEntry = pickerState
    ? entries[entryMapKey(pickerState.employee.id, pickerState.shiftDate)]
    : undefined;

  useEffect(() => {
    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (isReadOnly) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      const isUndoShortcut = key === "z" && !event.shiftKey;
      const isRedoShortcut =
        (key === "z" && event.shiftKey) ||
        (key === "y" && !event.shiftKey && !event.metaKey);

      if (isUndoShortcut) {
        if (!useScheduleStore.getState().historyPast.length) return;
        event.preventDefault();
        setPickerState(null);
        undo();
      } else if (isRedoShortcut) {
        if (!useScheduleStore.getState().historyFuture.length) return;
        event.preventDefault();
        setPickerState(null);
        redo();
      }
    }

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [isReadOnly, undo, redo]);

  return (
    <div className="min-w-0 space-y-3">
      {/* Auto-Fill Prompts (Weekend choice & Monday prev-Sunday reminder) */}
      {prompts.length > 0 && (
        <div className="space-y-2">
          {prompts.map((prompt) => (
            <div
              key={prompt.id}
              className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 text-[12.5px] ${
                prompt.type === "WEEKEND_CHOICE"
                  ? "border-brand/30 bg-brand-soft text-ink"
                  : "border-status-warn-text/20 bg-status-warn-bg text-status-warn-text"
              }`}
            >
              <div className="flex items-center gap-2">
                {prompt.type === "WEEKEND_CHOICE" ? (
                  <Sparkles className="h-4 w-4 shrink-0 text-brand" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span className="font-medium">{prompt.message}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {prompt.type === "WEEKEND_CHOICE" && prompt.targetDate && (
                  <>
                    {(["HP/S", "P", "M", "S"] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() =>
                          setCellShift({
                            employeeId: prompt.employeeId,
                            shiftDate: prompt.targetDate!,
                            shiftCode: code,
                          })
                        }
                        className="rounded-md border border-border-subtle bg-card px-2.5 py-1 font-mono text-[11.5px] font-bold text-ink transition-colors hover:border-brand hover:text-brand"
                      >
                        {code}
                      </button>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => dismissPrompt(prompt.id)}
                  aria-label="Tutup pemberitahuan"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium opacity-80 hover:bg-card/60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Abaikan</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Non-blocking Guardrail Warnings */}
      {warnings.length > 0 && (
        <div className="rounded-xl border border-status-warn-text/20 bg-status-warn-bg px-4 py-2.5 text-status-warn-text">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {warnings.length} Peringatan Operasional (Non-Blocking)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setWarningsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold hover:bg-card/50"
            >
              <span>{warningsExpanded ? "Ringkas" : "Lihat Rincian"}</span>
              {warningsExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {!warningsExpanded ? (
            <p className="mt-1 truncate text-[12px] opacity-90">
              {warnings[0].message}
              {warnings.length > 1
                ? ` (+${warnings.length - 1} peringatan lainnya)`
                : ""}
            </p>
          ) : (
            <ul className="mt-2 grid gap-1 text-[12px] sm:grid-cols-2">
              {warnings.map((warning, idx) => (
                <li
                  key={`${warning.type}_${warning.date}_${warning.employeeId ?? idx}`}
                  className="flex items-start gap-1.5"
                >
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-status-warn-text" />
                  <span>{warning.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Schedule Matrix Grid (Single page scroll + synced sticky day headers) */}
      <div
        className="rounded-xl border border-border-subtle bg-card"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        {/* Slim Utility Bar: Icon Sync Status, Undo/Redo & Keyboard Shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-border-subtle bg-sunken/35 px-3 py-1.5">
          <div className="flex items-center gap-2">
            {syncStatus === "SAVING" && (
              <span
                role="status"
                title="Menyimpan perubahan otomatis..."
                aria-label="Menyimpan perubahan otomatis"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-card text-brand"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              </span>
            )}
            {(syncStatus === "SAVED" || syncStatus === "IDLE") && (
              <span
                role="status"
                title="Tersimpan otomatis"
                aria-label="Tersimpan otomatis"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-status-success-border bg-status-success-bg text-status-success-text"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
            )}
            {syncStatus === "ERROR" && (
              <div className="inline-flex items-center gap-1.5">
                <span
                  role="alert"
                  title={syncError ?? "Gagal menyimpan perubahan"}
                  aria-label={syncError ?? "Gagal menyimpan perubahan"}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-status-danger-border bg-status-danger-bg text-status-danger-text"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => void retrySync()}
                  title="Coba sinkronkan ulang ke Supabase"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-status-danger-border bg-card px-2 text-[11px] font-semibold text-status-danger-text hover:bg-status-danger-bg"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            )}

            {!isReadOnly && (
              <div
                className="inline-flex items-center overflow-hidden rounded-md border border-border-subtle bg-card"
                role="group"
                aria-label="Riwayat edit jadwal"
              >
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={() => {
                    setPickerState(null);
                    undo();
                  }}
                  title="Undo perubahan terakhir (Ctrl/Cmd + Z)"
                  aria-label="Undo perubahan jadwal"
                  className="inline-flex h-7 items-center gap-1 px-2 text-[11.5px] font-semibold text-ink-secondary transition-colors hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <span aria-hidden="true" className="h-4 w-px bg-border-subtle" />
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={() => {
                    setPickerState(null);
                    redo();
                  }}
                  title="Redo perubahan (Ctrl/Cmd + Shift + Z)"
                  aria-label="Redo perubahan jadwal"
                  className="inline-flex h-7 items-center gap-1 px-2 text-[11.5px] font-semibold text-ink-secondary transition-colors hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {!isReadOnly && (
            <div className="hidden items-center gap-1.5 font-mono text-[11px] text-ink-muted md:flex">
              <span>↑↓←→</span>
              <span>·</span>
              <span>P, M, S, O, X, Del</span>
              <span>·</span>
              <span>Ctrl+Z / Shift+Z</span>
            </div>
          )}
        </div>

        {/* Sticky 0px-height anchor for floating day headers synced with horizontal scroll */}
        <div
          style={{ top: `${stickyTopOffset}px` }}
          className="sticky z-20 h-0 overflow-visible"
          aria-hidden="true"
        >
          {showFloatingHeader && colWidths.length === weekDates.length + 2 && (
            <div
              ref={floatingScrollRef}
              onScroll={handleFloatingHeaderScroll}
              className="overflow-x-auto border-b border-border-subtle bg-sunken [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ boxShadow: "0 4px 10px -2px rgba(15, 23, 42, 0.08)" }}
            >
              <div
                className="flex items-stretch bg-sunken"
                style={{
                  width: `${colWidths.reduce((acc, w) => acc + w, 0)}px`,
                }}
              >
                <div
                  className="sticky left-0 z-30 flex shrink-0 items-center border-r border-border-subtle bg-sunken px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary sm:px-3 sm:text-[11.5px]"
                  style={{
                    width: `${colWidths[0]}px`,
                    boxShadow: "var(--shadow-sticky)",
                  }}
                >
                  Karyawan / Jobdesk
                </div>
                {weekDates.map((date, idx) => (
                  <div
                    key={date}
                    className="shrink-0 border-r border-border-subtle bg-sunken px-2 py-2 text-center"
                    style={{ width: `${colWidths[idx + 1]}px` }}
                  >
                    <div className="text-[12px] font-bold text-ink">
                      {getIndonesianDayName(date)}
                    </div>
                    <div className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                      {formatShortDate(date)}
                    </div>
                  </div>
                ))}
                <div
                  className="flex shrink-0 items-center justify-center bg-sunken px-2.5 py-2 text-center text-[11.5px] font-bold uppercase tracking-wider text-ink-secondary"
                  style={{ width: `${colWidths[weekDates.length + 1]}px` }}
                >
                  Rekap
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          ref={tableScrollRef}
          onScroll={handleTableHorizontalScroll}
          className="overflow-x-auto rounded-b-xl"
        >
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead>
              <tr
                ref={theadRowRef}
                className="border-b border-border-subtle bg-sunken"
              >
                <th
                  scope="col"
                  className="sticky left-0 z-20 w-[138px] min-w-[138px] max-w-[148px] border-b border-r border-border-subtle bg-sunken px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary sm:w-[215px] sm:min-w-[215px] sm:max-w-none sm:px-3 sm:text-[11.5px]"
                  style={{ boxShadow: "var(--shadow-sticky)" }}
                >
                  Karyawan / Jobdesk
                </th>
                {weekDates.map((date) => (
                  <th
                    key={date}
                    scope="col"
                    className="min-w-[104px] border-b border-r border-border-subtle bg-sunken px-2 py-2 text-center"
                  >
                    <div className="text-[12px] font-bold text-ink">
                      {getIndonesianDayName(date)}
                    </div>
                    <div className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                      {formatShortDate(date)}
                    </div>
                  </th>
                ))}
                <th
                  scope="col"
                  className="min-w-[98px] border-b border-border-subtle bg-sunken px-2.5 py-2 text-center text-[11.5px] font-bold uppercase tracking-wider text-ink-secondary"
                >
                  Rekap
                </th>
              </tr>
            </thead>

            <tbody ref={tbodyRef}>
            {(() => {
              const hasCafeDivision = groupedDivisions.some(
                ({ division }) => division.name.trim().toUpperCase() === "CAFE"
              );

              const bakingTaskRow = (
                <tr>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b border-r border-border-subtle bg-card px-3 py-2"
                    style={{ boxShadow: "var(--shadow-sticky)" }}
                  >
                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
                      <Coffee className="h-3.5 w-3.5 text-status-amber-text" />
                      <span>BAKING (CAFE)</span>
                    </div>
                    <div className="text-[11px] font-normal text-ink-secondary">
                      Kru Cafe aktif di {homeBranchCode}
                    </div>
                  </th>

                  {weekDates.map((date) => {
                    const task = dailyTasks[taskMapKey(date, "BAKING")];
                    const selectedEmployeeId = task?.employee_id ?? "";
                    const availableCrew = getAvailableBakingCrew({
                      targetDate: date,
                      employees: engineEmployees,
                      entries: engineEntries,
                      homeBranchCode,
                    });

                    const isSelectedUnavailable =
                      Boolean(selectedEmployeeId) &&
                      !availableCrew.some((c) => c.id === selectedEmployeeId);
                    const unavailableEmp = isSelectedUnavailable
                      ? employeeByIdMap.get(selectedEmployeeId)
                      : undefined;

                    return (
                      <td
                        key={date}
                        className="border-b border-r border-border-subtle bg-status-amber-bg/45 px-1.5 py-1.5"
                      >
                        <select
                          aria-label={`Petugas BAKING ${getIndonesianDayName(date)} ${date}`}
                          value={selectedEmployeeId}
                          disabled={isReadOnly}
                          onChange={(e) =>
                            setBakingEmployee(date, e.target.value || null)
                          }
                          className={`h-8 w-full rounded-md border pl-2 text-[11.5px] font-medium focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-75 ${
                            isSelectedUnavailable
                              ? "border-status-danger-border bg-status-danger-bg text-status-danger-text"
                              : "border-border-subtle bg-card text-ink"
                          }`}
                        >
                          <option value="">— Pilih —</option>
                          {isSelectedUnavailable && (
                            <option value={selectedEmployeeId}>
                              {unavailableEmp?.name ?? "Kru"} (Tidak Masuk)
                            </option>
                          )}
                          {availableCrew.map((crew) => (
                            <option key={crew.id} value={crew.id}>
                              {crew.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}

                  <td className="border-b border-border-subtle bg-status-amber-bg/45 px-2 py-1.5 text-center font-mono text-[11px] text-ink-muted">
                    7 Hari
                  </td>
                </tr>
              );

              return (
                <>
                  {groupedDivisions.map(({ division, members }) => {
                    const isCafeDivision =
                      division.name.trim().toUpperCase() === "CAFE";

                    return (
                      <Fragment key={division.id}>
                        <tr className="bg-banner">
                          <th
                            scope="rowgroup"
                            className="sticky left-0 z-10 border-b border-r border-border-subtle bg-banner px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-ink"
                            style={{ boxShadow: "var(--shadow-sticky)" }}
                          >
                            {division.name}
                          </th>
                          <td
                            colSpan={weekDates.length + 1}
                            className="border-b border-border-subtle bg-banner px-3 py-1.5 text-[11px] font-medium text-ink-secondary"
                          >
                            {members.length} personel
                          </td>
                        </tr>

                        {members.map((employee) => {
                          const rowIdx =
                            employeeRowIndexMap.get(employee.id) ?? 0;
                          let masukCount = 0;
                          let offCount = 0;

                          for (const date of weekDates) {
                            const cell =
                              entries[entryMapKey(employee.id, date)];
                            const code =
                              cell?.shift_code.trim().toUpperCase() ?? "";
                            if (!code || code === "X") continue;
                            if (code === "OFF") {
                              offCount += 1;
                            } else {
                              masukCount += 1;
                            }
                          }

                          return (
                            <tr
                              key={employee.id}
                              className="transition-colors hover:bg-canvas/60"
                            >
                              <th
                                scope="row"
                                className="sticky left-0 z-10 border-b border-r border-border-subtle bg-card px-3 py-1.5 font-normal"
                                style={{ boxShadow: "var(--shadow-sticky)" }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-[13px] font-semibold text-ink">
                                    {employee.name}
                                  </span>
                                  {employee.is_backup && (
                                    <span className="shrink-0 rounded bg-shift-x-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted border border-border-subtle">
                                      BACKUP
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-[11px] text-ink-secondary">
                                  {employee.jobdesk}
                                </div>
                              </th>

                              {weekDates.map((date, colIdx) => {
                                const cell =
                                  entries[entryMapKey(employee.id, date)];
                                const isFocused =
                                  focusedCoord?.rowIdx === rowIdx &&
                                  focusedCoord?.colIdx === colIdx;
                                const isPickerTarget =
                                  pickerState?.employee.id === employee.id &&
                                  pickerState?.shiftDate === date;

                                return (
                                  <td
                                    key={date}
                                    className="h-[42px] border-b border-r border-border-subtle p-0 md:h-[38px]"
                                  >
                                    <button
                                      ref={(el) =>
                                        registerCellRef(rowIdx, colIdx, el)
                                      }
                                      type="button"
                                      onFocus={() =>
                                        setFocusedCoord({ rowIdx, colIdx })
                                      }
                                      onClick={(e) =>
                                        openPickerForCell(
                                          employee,
                                          date,
                                          rowIdx,
                                          colIdx,
                                          e.currentTarget
                                        )
                                      }
                                      onKeyDown={(e) =>
                                        handleCellKeyDown(
                                          e,
                                          employee,
                                          date,
                                          rowIdx,
                                          colIdx
                                        )
                                      }
                                      aria-label={`${employee.name} ${getIndonesianDayName(date)} ${date}: ${cell?.shift_code || "Kosong"}`}
                                      className={`scroll-mt-32 flex h-full w-full items-center justify-center px-1.5 transition-colors focus:outline-none ${
                                        isFocused || isPickerTarget
                                          ? "ring-2 ring-inset ring-brand bg-brand-soft/40"
                                          : "hover:bg-sunken/70"
                                      }`}
                                    >
                                      {cell?.shift_code ? (
                                        <ShiftBadge
                                          shiftCode={cell.shift_code}
                                          branchCode={cell.branch_code}
                                          homeBranchCode={homeBranchCode}
                                          isAutoFilled={cell.is_auto_filled}
                                        />
                                      ) : (
                                        <span className="font-mono text-[11px] text-ink-muted/60">
                                          —
                                        </span>
                                      )}
                                    </button>
                                  </td>
                                );
                              })}

                              <td className="border-b border-border-subtle px-2 py-1.5 text-center font-mono text-[11.5px] tabular-nums">
                                <span className="font-semibold text-ink">
                                  {masukCount}M
                                </span>
                                <span className="mx-1 text-ink-muted">·</span>
                                <span
                                  className={
                                    offCount > 0
                                      ? "font-semibold text-status-danger-text"
                                      : "text-ink-muted"
                                  }
                                >
                                  {offCount} OFF
                                </span>
                              </td>
                            </tr>
                          );
                        })}

                        {isCafeDivision && bakingTaskRow}
                      </Fragment>
                    );
                  })}

                  {!hasCafeDivision && bakingTaskRow}
                </>
              );
            })()}
          </tbody>

          {/* Real-time Headcount Summary Footer */}
          <tfoot>
            <tr className="bg-sunken">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-r border-border-subtle bg-sunken px-3 py-2 text-[12px] font-bold text-ink"
                style={{ boxShadow: "var(--shadow-sticky)" }}
              >
                TOTAL MASUK
              </th>
              {dailyHeadcounts.map((day) => (
                <td
                  key={day.date}
                  className="border-b border-r border-border-subtle bg-sunken px-2 py-2 text-center font-mono text-[13px] font-bold text-ink tabular-nums"
                >
                  {day.totalMasuk}
                </td>
              ))}
              <td className="border-b border-border-subtle bg-sunken px-2 py-2 text-center font-mono text-[11.5px] font-semibold text-ink-secondary tabular-nums">
                {dailyHeadcounts.reduce((acc, d) => acc + d.totalMasuk, 0)}
              </td>
            </tr>

            <tr className="bg-sunken">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-r border-border-subtle bg-sunken px-3 py-2 text-[12px] font-bold text-status-danger-text"
                style={{ boxShadow: "var(--shadow-sticky)" }}
              >
                TOTAL OFF
              </th>
              {dailyHeadcounts.map((day) => (
                <td
                  key={day.date}
                  className="border-b border-r border-border-subtle bg-sunken px-2 py-2 text-center font-mono text-[13px] font-bold text-status-danger-text tabular-nums"
                >
                  {day.totalOff}
                </td>
              ))}
              <td className="border-b border-border-subtle bg-sunken px-2 py-2 text-center font-mono text-[11.5px] font-semibold text-status-danger-text tabular-nums">
                {dailyHeadcounts.reduce((acc, d) => acc + d.totalOff, 0)}
              </td>
            </tr>

            <tr className="bg-sunken/70">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-r border-border-subtle bg-sunken px-3 py-1.5 text-[11.5px] font-semibold text-ink-secondary"
                style={{ boxShadow: "var(--shadow-sticky)" }}
              >
                FISIK {homeBranchCode}
              </th>
              {dailyHeadcounts.map((day) => (
                <td
                  key={day.date}
                  className="border-b border-r border-border-subtle bg-sunken/70 px-2 py-1.5 text-center font-mono text-[12px] font-semibold text-status-success-text tabular-nums"
                >
                  {day.physicalHomeCount}
                </td>
              ))}
              <td className="border-b border-border-subtle bg-sunken/70 px-2 py-1.5 text-center font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                {dailyHeadcounts.reduce(
                  (acc, d) => acc + d.physicalHomeCount,
                  0
                )}
              </td>
            </tr>

            <tr className="bg-sunken/70">
              <th
                scope="row"
                className="sticky left-0 z-10 border-r border-border-subtle bg-sunken px-3 py-1.5 text-[11.5px] font-semibold text-ink-secondary"
                style={{ boxShadow: "var(--shadow-sticky)" }}
              >
                LUAR CABANG
              </th>
              {dailyHeadcounts.map((day) => (
                <td
                  key={day.date}
                  className={`border-r border-border-subtle bg-sunken/70 px-2 py-1.5 text-center font-mono text-[12px] font-semibold tabular-nums ${
                    day.bkoCount > 0 ? "text-shift-bko-text" : "text-ink-muted"
                  }`}
                >
                  {day.bkoCount}
                </td>
              ))}
              <td className="bg-sunken/70 px-2 py-1.5 text-center font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                {dailyHeadcounts.reduce((acc, d) => acc + d.bkoCount, 0)}
              </td>
            </tr>
          </tfoot>
            </table>
          </div>
        </div>

      {/* Keterangan Kode & Warna (Legend) */}
      <ShiftLegend homeBranchCode={homeBranchCode} />

      {/* Quick-Picker Popover / Mobile Bottom-Sheet */}
      {pickerState && (
        <QuickPicker
          employee={pickerState.employee}
          shiftDate={pickerState.shiftDate}
          currentShiftCode={pickerEntry?.shift_code ?? ""}
          currentBranchCode={pickerEntry?.branch_code ?? homeBranchCode}
          homeBranchCode={homeBranchCode}
          branches={activeBranches}
          anchorRect={pickerState.anchorRect}
          onSelectShift={(shiftCode, branchCode) => {
            setCellShift({
              employeeId: pickerState.employee.id,
              shiftDate: pickerState.shiftDate,
              shiftCode,
              branchCode,
            });
          }}
          onClear={() => {
            clearCellShift(pickerState.employee.id, pickerState.shiftDate);
          }}
          onClose={() => {
            const { rowIdx, colIdx } = pickerState;
            setPickerState(null);
            requestAnimationFrame(() => focusCell(rowIdx, colIdx));
          }}
        />
      )}
    </div>
  );
}
