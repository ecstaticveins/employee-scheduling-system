"use client";

import { useState, useTransition, type FormEvent } from "react";
import { AlertCircle, CalendarPlus, Loader2, X } from "lucide-react";
import { createScheduleAction } from "@/app/(dashboard)/schedule/actions";
import {
  addDaysISO,
  formatIndonesianDate,
  formatIndonesianDateRange,
  getISODayOfWeek,
  getIndonesianDayName,
  getTodayWIBISO,
  isMondayISO,
} from "@/lib/date-utils";

interface MondayOption {
  value: string;
  label: string;
}

function getDefaultNextMondayISO(): string {
  const todayWIB = getTodayWIBISO();
  const day = getISODayOfWeek(todayWIB); // 1 = Mon ... 7 = Sun
  const diffToMonday = day === 1 ? 0 : 8 - day;
  return addDaysISO(todayWIB, diffToMonday);
}

function buildMondayOptions(): MondayOption[] {
  const todayWIB = getTodayWIBISO();
  const day = getISODayOfWeek(todayWIB);
  const currentWeekMonday = addDaysISO(todayWIB, -(day - 1));
  const options: MondayOption[] = [];

  for (let weekOffset = -4; weekOffset <= 12; weekOffset++) {
    const mondayISO = addDaysISO(currentWeekMonday, weekOffset * 7);
    const tag =
      weekOffset === 0
        ? " (Minggu ini)"
        : weekOffset === 1
          ? " (Minggu depan)"
          : "";
    options.push({
      value: mondayISO,
      label: `Senin, ${formatIndonesianDate(mondayISO)}${tag}`,
    });
  }

  return options;
}

export function CreateScheduleButton({
  label = "Buat Jadwal Baru",
}: {
  label?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [mondayOptions, setMondayOptions] = useState<MondayOption[]>([]);
  const [useManualCalendar, setUseManualCalendar] = useState(false);
  const [autoSnapNotice, setAutoSnapNotice] = useState<string | null>(null);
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

  const displayedMondayOptions = (() => {
    if (
      !isDateValidMonday ||
      mondayOptions.some((opt) => opt.value === startDate)
    ) {
      return mondayOptions;
    }
    return [
      ...mondayOptions,
      {
        value: startDate,
        label: `Senin, ${formatIndonesianDate(startDate)}`,
      },
    ].sort((a, b) => a.value.localeCompare(b.value));
  })();

  function handleOpen() {
    setErrorMessage(null);
    setAutoSnapNotice(null);
    setUseManualCalendar(false);
    setMondayOptions(buildMondayOptions());
    setStartDate(getDefaultNextMondayISO());
    setIsOpen(true);
  }

  function handleSelectMonday(value: string) {
    setStartDate(value);
    setErrorMessage(null);
    setAutoSnapNotice(null);
  }

  function handleDateChange(value: string) {
    setErrorMessage(null);
    if (!value) {
      setStartDate("");
      setAutoSnapNotice(null);
      return;
    }

    try {
      if (isMondayISO(value)) {
        setStartDate(value);
        setAutoSnapNotice(null);
      } else {
        const isoDay = getISODayOfWeek(value);
        const snappedMonday = addDaysISO(value, -(isoDay - 1));
        const pickedDayName = getIndonesianDayName(value);
        setStartDate(snappedMonday);
        setAutoSnapNotice(
          `Tanggal ${formatIndonesianDate(value)} (${pickedDayName}) otomatis diarahkan ke hari Senin (${formatIndonesianDate(snappedMonday)}).`
        );
      }
    } catch {
      setStartDate(value);
      setAutoSnapNotice(null);
    }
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
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="schedule-start-date"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Tanggal Mulai (Wajib Hari Senin)
                  </label>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setUseManualCalendar((prev) => !prev);
                      setAutoSnapNotice(null);
                    }}
                    className="text-[11.5px] font-medium text-brand hover:text-brand-hover hover:underline disabled:opacity-50"
                  >
                    {useManualCalendar
                      ? "Pilih dari daftar Senin"
                      : "Pilih tanggal lain"}
                  </button>
                </div>

                {useManualCalendar ? (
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
                ) : (
                  <select
                    id="schedule-start-date"
                    required
                    disabled={isPending}
                    value={startDate}
                    onChange={(e) => handleSelectMonday(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13.5px] font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-sunken"
                  >
                    {displayedMondayOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )}

                {autoSnapNotice && (
                  <p className="rounded-md border border-brand/20 bg-brand-soft px-2.5 py-1.5 text-[12px] font-medium leading-snug text-brand">
                    {autoSnapNotice}
                  </p>
                )}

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
