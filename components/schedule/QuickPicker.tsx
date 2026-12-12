"use client";

import { useEffect, useState } from "react";
import { Building2, Trash2, X } from "lucide-react";
import { getIndonesianDayName } from "@/lib/date-utils";
import type { BranchRow, EmployeeRow } from "@/store/useScheduleStore";

export interface PickerAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface QuickPickerProps {
  employee: EmployeeRow;
  shiftDate: string;
  currentShiftCode: string;
  currentBranchCode: string;
  homeBranchCode: string;
  branches: BranchRow[];
  anchorRect: PickerAnchorRect | null;
  onSelectShift: (shiftCode: string, branchCode: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const SHIFT_GROUPS: {
  title: string;
  items: { code: string; badgeClass: string }[];
}[] = [
  {
    title: "Reguler",
    items: [
      { code: "P", badgeClass: "bg-shift-p-bg text-shift-p-text" },
      { code: "M", badgeClass: "bg-shift-m-bg text-shift-m-text" },
      { code: "S", badgeClass: "bg-shift-s-bg text-shift-s-text" },
    ],
  },
  {
    title: "Hari Pendek (5,5 Jam)",
    items: [
      { code: "HP", badgeClass: "bg-shift-hp-bg text-shift-hp-text" },
      { code: "HP/S", badgeClass: "bg-shift-hp-bg text-shift-hp-text" },
    ],
  },
  {
    title: "Khusus & Libur",
    items: [
      { code: "OFF", badgeClass: "bg-shift-off-bg text-shift-off-text" },
      { code: "MOD", badgeClass: "bg-shift-full-bg text-shift-full-text" },
      { code: "FULL", badgeClass: "bg-shift-full-bg text-shift-full-text" },
      { code: "P (Guide)", badgeClass: "bg-shift-p-bg text-shift-p-text" },
      {
        code: "X",
        badgeClass:
          "bg-shift-x-bg text-shift-x-text border border-border-subtle",
      },
    ],
  },
];

export function QuickPicker({
  employee,
  shiftDate,
  currentShiftCode,
  currentBranchCode,
  homeBranchCode,
  branches,
  anchorRect,
  onSelectShift,
  onClear,
  onClose,
}: QuickPickerProps) {
  const [selectedBranch, setSelectedBranch] = useState(
    currentBranchCode || homeBranchCode
  );
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });

  useEffect(() => {
    setSelectedBranch(currentBranchCode || homeBranchCode);
  }, [currentBranchCode, homeBranchCode, employee.id, shiftDate]);

  useEffect(() => {
    const updateSize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const isMobile = viewport.width < 768;
  const popoverWidth = 264;
  const popoverEstimatedHeight = 340;

  let desktopTop = 80;
  let desktopLeft = 80;

  if (!isMobile && anchorRect) {
    const spaceBelow = viewport.height - anchorRect.bottom;
    desktopTop =
      spaceBelow >= popoverEstimatedHeight + 12
        ? anchorRect.bottom + 6
        : Math.max(12, anchorRect.top - popoverEstimatedHeight - 6);

    desktopLeft = Math.min(
      Math.max(12, anchorRect.left),
      Math.max(12, viewport.width - popoverWidth - 12)
    );
  }

  function handleBranchChange(nextBranch: string) {
    setSelectedBranch(nextBranch);
    const trimmedCurrent = currentShiftCode.trim().toUpperCase();
    if (trimmedCurrent && trimmedCurrent !== "OFF" && trimmedCurrent !== "X") {
      onSelectShift(currentShiftCode, nextBranch);
    }
  }

  const isExternalBranch =
    selectedBranch.toUpperCase() !== homeBranchCode.toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {isMobile && (
        <div
          className="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
          onClick={onClose}
        />
      )}

      <div
        role="dialog"
        aria-label={`Pilih shift untuk ${employee.name}`}
        style={
          isMobile
            ? { boxShadow: "var(--shadow-overlay)" }
            : {
                top: desktopTop,
                left: desktopLeft,
                width: popoverWidth,
                boxShadow: "var(--shadow-overlay)",
              }
        }
        className={
          isMobile
            ? "fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-border-subtle bg-card p-4 pb-6"
            : "fixed z-50 rounded-xl border border-border-strong bg-card p-3.5"
        }
      >
        <div className="mb-3 flex items-start justify-between gap-2 border-b border-border-subtle pb-2.5">
          <div>
            <div className="text-[13.5px] font-bold text-ink">
              {employee.name}
            </div>
            <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
              {employee.jobdesk} · {getIndonesianDayName(shiftDate)}, {shiftDate}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih shift"
            className="rounded-lg p-1 text-ink-muted hover:bg-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {SHIFT_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                {group.title}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((item) => {
                  const isSelected =
                    currentShiftCode.trim().toUpperCase() ===
                    item.code.toUpperCase();
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        const targetBranch =
                          item.code === "OFF" || item.code === "X"
                            ? homeBranchCode
                            : selectedBranch;
                        onSelectShift(item.code, targetBranch);
                        onClose();
                      }}
                      className={`inline-flex min-h-[34px] min-w-[46px] items-center justify-center rounded-md px-2.5 py-1 font-mono text-[12px] font-bold transition-transform active:scale-95 md:min-h-[28px] ${item.badgeClass} ${
                        isSelected ? "ring-2 ring-brand ring-offset-1" : ""
                      }`}
                    >
                      {item.code}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="border-t border-border-subtle pt-2.5">
            <label
              htmlFor="quick-picker-branch"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary"
            >
              <Building2 className="h-3.5 w-3.5 text-brand" />
              <span>Lokasi Cabang (Default {homeBranchCode})</span>
            </label>
            <select
              id="quick-picker-branch"
              value={selectedBranch}
              onChange={(e) => handleBranchChange(e.target.value)}
              className="h-9 w-full rounded-lg border border-border-subtle bg-card px-2.5 text-[12.5px] font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              {branches.map((branch) => (
                <option key={branch.code} value={branch.code}>
                  {branch.code} — {branch.name}
                  {branch.is_home_branch ? " (Utama)" : " (BKO)"}
                </option>
              ))}
            </select>

            {isExternalBranch && !currentShiftCode.trim() && (
              <button
                type="button"
                onClick={() => {
                  onSelectShift(selectedBranch, selectedBranch);
                  onClose();
                }}
                className="mt-2 h-8 w-full rounded-lg bg-shift-bko-bg px-2.5 font-mono text-[12px] font-bold text-shift-bko-text hover:opacity-90"
              >
                Isi BKO ({selectedBranch})
              </button>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border-subtle pt-2">
            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-shift-off-text hover:bg-shift-off-bg"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Kosongkan</span>
            </button>
            <span className="font-mono text-[10.5px] text-ink-muted">
              Esc tutup
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
