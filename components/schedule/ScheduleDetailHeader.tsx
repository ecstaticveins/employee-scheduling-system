"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  Loader2,
  LockOpen,
  RotateCcw,
  Wand2,
  X,
} from "lucide-react";
import {
  resetScheduleAction,
  updateScheduleStatusAction,
  type ScheduleStatus,
} from "@/app/(dashboard)/schedule/actions";
import { formatIndonesianDateRange } from "@/lib/date-utils";
import { useScheduleStore } from "@/store/useScheduleStore";
import { ExportScheduleButton } from "@/components/schedule/ExportScheduleModal";
import {
  normalizeScheduleStatus,
  StatusBadge,
} from "@/components/schedule/StatusBadge";

interface ScheduleDetailHeaderProps {
  scheduleId: string;
  startDate: string;
  endDate: string;
  status: string;
}

const STATUS_OPTIONS: { value: ScheduleStatus; label: string }[] = [
  { value: "DRAFT", label: "DRAFT (Penyusunan)" },
  { value: "REVIEW_AM", label: "REVIEW AM (Diajukan)" },
  { value: "APPROVED", label: "APPROVED (Disetujui)" },
];

export function ScheduleDetailHeader({
  scheduleId,
  startDate,
  endDate,
  status,
}: ScheduleDetailHeaderProps) {
  const router = useRouter();
  const [currentStatus, setCurrentStatus] = useState<ScheduleStatus>(() =>
    normalizeScheduleStatus(status)
  );
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "info" | "error";
    message: string;
  } | null>(null);
  const [isStatusPending, startStatusTransition] = useTransition();
  const [isResetPending, startResetTransition] = useTransition();

  async function handleAutoFill() {
    if (currentStatus === "APPROVED" || isAutoFilling) return;
    setFeedback(null);
    setIsAutoFilling(true);

    try {
      const stats = await useScheduleStore.getState().runWeeklyAutoFill();
      const storeSyncStatus = useScheduleStore.getState().syncStatus;
      const storeSyncError = useScheduleStore.getState().syncError;

      if (storeSyncStatus === "ERROR") {
        setFeedback({
          type: "error",
          message:
            storeSyncError ??
            "Auto-fill berhasil di tampilan lokal, tetapi gagal menyimpan ke server. Klik Coba Lagi di toolbar matriks.",
        });
        return;
      }

      if (stats.filledCellsCount === 0 && stats.assignedBakingCount === 0) {
        setFeedback({
          type: "info",
          message:
            "Semua sel jadwal sudah terisi. Gunakan Reset Jadwal jika ingin mengulang otomatis.",
        });
        return;
      }

      if (stats.filledCellsCount === 0 && stats.assignedBakingCount > 0) {
        setFeedback({
          type: "success",
          message: `Semua sel shift sudah terisi. Berhasil melengkapi ${stats.assignedBakingCount} tugas Baking.`,
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Berhasil melengkapi ${stats.filledCellsCount} sel kosong & ${stats.assignedBakingCount} tugas Baking.`,
      });
    } finally {
      setIsAutoFilling(false);
    }
  }

  function handleStatusChange(nextStatus: ScheduleStatus) {
    if (nextStatus === currentStatus) return;
    const previousStatus = currentStatus;
    setCurrentStatus(nextStatus);
    useScheduleStore.getState().setScheduleStatus(nextStatus);
    setFeedback(null);

    startStatusTransition(async () => {
      const result = await updateScheduleStatusAction(scheduleId, nextStatus);
      if (result.error) {
        setCurrentStatus(previousStatus);
        useScheduleStore.getState().setScheduleStatus(previousStatus);
        setFeedback({ type: "error", message: result.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Status jadwal diperbarui menjadi ${nextStatus.replace("_", " ")}.`,
      });
      router.refresh();
    });
  }

  function handleConfirmReset() {
    setFeedback(null);
    startResetTransition(async () => {
      const result = await resetScheduleAction(scheduleId);
      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        setIsResetDialogOpen(false);
        return;
      }
      setIsResetDialogOpen(false);
      setFeedback({
        type: "success",
        message: `Jadwal direset bersih. ${result.data?.restoredCount ?? 0} entri default (FULL & X) dipulihkan.`,
      });
      router.refresh();
    });
  }

  return (
    <>
      <div
        className="rounded-xl border border-border-subtle bg-card p-4 sm:p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-secondary transition-colors hover:text-brand"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Daftar Jadwal</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[20px] font-bold tracking-tight text-ink tabular-nums sm:text-[22px]">
                {formatIndonesianDateRange(startDate, endDate)}
              </h1>
              <StatusBadge status={currentStatus} />
            </div>

            <p className="font-mono text-[12px] text-ink-muted tabular-nums">
              Periode: {startDate} s/d {endDate} (Senin – Minggu)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <label
                htmlFor="schedule-status-select"
                className="shrink-0 text-[12.5px] font-medium text-ink-secondary"
              >
                Status:
              </label>
              <select
                id="schedule-status-select"
                value={currentStatus}
                disabled={isStatusPending || isResetPending || isAutoFilling}
                onChange={(e) =>
                  handleStatusChange(e.target.value as ScheduleStatus)
                }
                className="h-9 flex-1 rounded-lg border border-border-subtle bg-card pl-3 text-[13px] font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:bg-sunken sm:flex-none"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {isStatusPending && (
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
              )}
            </div>

            <ExportScheduleButton />

            <button
              type="button"
              disabled={
                isAutoFilling ||
                isResetPending ||
                isStatusPending ||
                currentStatus === "APPROVED"
              }
              title={
                currentStatus === "APPROVED"
                  ? "Buka revisi terlebih dahulu untuk menjalankan Auto-Fill"
                  : "Lengkapi sel kosong menggunakan aturan Hybrid 4-Tahap"
              }
              onClick={() => void handleAutoFill()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-soft px-3 text-[13px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAutoFilling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>{isAutoFilling ? "Mengisi..." : "Auto-Fill Jadwal"}</span>
            </button>

            {currentStatus === "APPROVED" && (
              <button
                type="button"
                disabled={isStatusPending || isResetPending}
                onClick={() => handleStatusChange("DRAFT")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-card px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-sunken focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LockOpen className="h-3.5 w-3.5 text-brand" />
                <span>Buka Revisi</span>
              </button>
            )}

            <button
              type="button"
              disabled={
                isAutoFilling ||
                isResetPending ||
                isStatusPending ||
                currentStatus === "APPROVED"
              }
              title={
                currentStatus === "APPROVED"
                  ? "Buka revisi terlebih dahulu untuk mereset jadwal"
                  : "Reset seluruh shift pada periode ini"
              }
              onClick={() => setIsResetDialogOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 text-[13px] font-semibold text-status-danger-text transition-colors hover:bg-status-danger-text hover:text-white focus:outline-none focus:ring-2 focus:ring-status-danger-text/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Jadwal</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] font-medium ${
              feedback.type === "error"
                ? "border-status-danger-border bg-status-danger-bg text-status-danger-text"
                : feedback.type === "info"
                  ? "border-brand/25 bg-brand-soft text-brand"
                  : "border-status-success-border bg-status-success-bg text-status-success-text"
            }`}
          >
            {feedback.type === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : feedback.type === "info" ? (
              <Info className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {isResetDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isResetPending) {
              setIsResetDialogOpen(false);
            }
          }}
        >
          <div
            className="w-full max-w-[420px] rounded-xl border border-border-subtle bg-card p-6"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-status-danger-bg text-status-danger-text">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h2
                  id="reset-dialog-title"
                  className="text-[16px] font-bold text-ink"
                >
                  Konfirmasi Reset Jadwal
                </h2>
              </div>
              <button
                type="button"
                disabled={isResetPending}
                onClick={() => setIsResetDialogOpen(false)}
                aria-label="Tutup dialog"
                className="rounded-lg p-1 text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-[13.5px] leading-relaxed text-ink-secondary">
              Tindakan ini akan menghapus seluruh entri shift (
              <span className="font-mono text-[12px] text-ink">
                shift_entries
              </span>
              ) dan petugas harian (
              <span className="font-mono text-[12px] text-ink">
                daily_tasks
              </span>
              ) untuk periode{" "}
              <span className="font-semibold text-ink">
                {formatIndonesianDateRange(startDate, endDate)}
              </span>
              , lalu mengembalikan nilai default{" "}
              <span className="rounded bg-shift-full-bg px-1.5 py-0.5 font-mono text-[11px] font-bold text-shift-full-text border border-shift-full-border">
                FULL
              </span>{" "}
              (Security) dan{" "}
              <span className="rounded bg-shift-x-bg px-1.5 py-0.5 font-mono text-[11px] font-bold text-shift-x-text border border-shift-x-border">
                X
              </span>{" "}
              (Backup).
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isResetPending}
                onClick={() => setIsResetDialogOpen(false)}
                className="h-9 rounded-lg border border-border-subtle bg-card px-3.5 text-[13px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isResetPending}
                onClick={handleConfirmReset}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-status-danger-text px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isResetPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mereset...</span>
                  </>
                ) : (
                  <span>Ya, Reset Jadwal</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
