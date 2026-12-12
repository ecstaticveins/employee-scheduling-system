"use client";

import { useState, useTransition, type FormEvent } from "react";
import { AlertCircle, CalendarPlus, Loader2, X } from "lucide-react";
import { createScheduleAction } from "@/app/(dashboard)/schedule/actions";
import {
  addDaysISO,
  formatIndonesianDate,
  formatIndonesianDateRange,
  getIndonesianDayName,
  isMondayISO,
} from "@/lib/date-utils";

function getDefaultNextMondayISO(): string {
  const now = new Date();
  const localToday = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  );
  const day = localToday.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = day === 1 ? 0 : day === 0 ? 1 : 8 - day;
  localToday.setUTCDate(localToday.getUTCDate() + diffToMonday);

  const y = localToday.getUTCFullYear();
  const m = String(localToday.getUTCMonth() + 1).padStart(2, "0");
  const d = String(localToday.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function CreateScheduleButton({
  label = "Buat Jadwal Baru",
}: {
  label?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDateValidMonday = (() => {
    if (!startDate) return false;
    try {
      return isMondayISO(startDate);
    } catch {
      return false;
    }
  })();

  const endDate = isDateValidMonday ? addDaysISO(startDate, 6) : null;
  const nonMondayDayName = (() => {
    if (!startDate || isDateValidMonday) return null;
    try {
      return getIndonesianDayName(startDate);
    } catch {
      return null;
    }
  })();

  function handleOpen() {
    setErrorMessage(null);
    setStartDate(getDefaultNextMondayISO());
    setIsOpen(true);
  }

  function handleDateChange(value: string) {
    setStartDate(value);
    setErrorMessage(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!isDateValidMonday) {
      setErrorMessage(
        "Tanggal mulai jadwal wajib jatuh pada hari Senin. Silakan pilih tanggal hari Senin."
      );
      return;
    }

    startTransition(async () => {
      const result = await createScheduleAction(startDate);
      if (result?.error) {
        setErrorMessage(result.error);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        <CalendarPlus className="h-4 w-4" />
        <span>{label}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-schedule-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isPending) {
              setIsOpen(false);
            }
          }}
        >
          <div
            className="w-full max-w-[440px] rounded-xl border border-border-subtle bg-card p-6"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-schedule-title"
                  className="text-[17px] font-bold text-ink"
                >
                  Buat Jadwal Minggu Baru
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-secondary">
                  Pilih tanggal hari Senin. Shift default (FULL &amp; X) akan
                  otomatis disiapkan untuk 7 hari.
                </p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setIsOpen(false)}
                aria-label="Tutup modal"
                className="rounded-lg p-1 text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-[12.5px] leading-snug text-status-danger-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="schedule-start-date"
                  className="block text-[13px] font-medium text-ink"
                >
                  Tanggal Mulai (Wajib Hari Senin)
                </label>
                <input
                  id="schedule-start-date"
                  type="date"
                  min="2024-01-01"
                  step={7}
                  required
                  disabled={isPending}
                  value={startDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13.5px] text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-sunken"
                />
                {nonMondayDayName && (
                  <p className="text-[12px] font-medium text-status-danger-text">
                    Tanggal yang dipilih jatuh pada hari{" "}
                    <span className="font-semibold">{nonMondayDayName}</span>.
                    Harap pilih tanggal hari Senin.
                  </p>
                )}
              </div>

              {isDateValidMonday && endDate && (
                <div className="rounded-lg border border-border-subtle bg-sunken px-3.5 py-3">
                  <div className="text-[11.5px] font-medium text-ink-secondary">
                    Pratinjau Periode Jadwal (Senin – Minggu)
                  </div>
                  <div className="mt-0.5 text-[14.5px] font-bold text-ink">
                    {formatIndonesianDateRange(startDate, endDate)}
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11.5px] text-ink-secondary tabular-nums">
                    <span>Mulai: {formatIndonesianDate(startDate)}</span>
                    <span>Selesai: {formatIndonesianDate(endDate)}</span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setIsOpen(false)}
                  className="h-9 rounded-lg border border-border-subtle bg-card px-3.5 text-[13px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending || !isDateValidMonday}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Membuat...</span>
                    </>
                  ) : (
                    <span>Buat &amp; Buka Jadwal</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
