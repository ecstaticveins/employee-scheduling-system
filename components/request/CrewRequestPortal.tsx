"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  formatIndonesianDate,
  formatIndonesianShortDate,
  getIndonesianDayName,
} from "@/lib/date-utils";

export interface PublicDivision {
  id: string;
  name: string;
  sort_order: number;
}

export interface PublicEmployee {
  id: string;
  name: string;
  division_id: string;
  is_active: boolean;
}

interface ShiftRequestItem {
  id: string;
  employee_id: string;
  request_type: string;
  target_date: string;
  target_employee_id: string | null;
  reason: string | null;
  status: string;
  created_at: string;
}

interface SwappableDateOption {
  shift_date: string;
  shift_code: string;
  branch_code: string;
  schedule_status: string;
}

const STORAGE_KEY = "xxi_crew_request_employee_id";

function getStatusDisplay(status: string): {
  label: string;
  className: string;
  Icon: typeof Clock;
} {
  switch (status) {
    case "APPROVED":
      return {
        label: "Disetujui",
        className: "bg-status-success-bg text-status-success-text",
        Icon: CheckCircle2,
      };
    case "REJECTED":
      return {
        label: "Ditolak",
        className: "bg-status-danger-bg text-status-danger-text",
        Icon: XCircle,
      };
    default:
      return {
        label: "Menunggu SPV",
        className: "bg-status-warn-bg text-status-warn-text",
        Icon: Clock,
      };
  }
}

function formatSwappableDateLabel(item: SwappableDateOption): string {
  const dayName = getIndonesianDayName(item.shift_date);
  const shortDate = formatIndonesianShortDate(item.shift_date);
  const branchTag =
    item.branch_code && item.branch_code.toUpperCase() !== "TSM"
      ? ` (${item.branch_code})`
      : "";
  return `${dayName}, ${shortDate} — Shift ${item.shift_code}${branchTag}`;
}

export function CrewRequestPortal({
  divisions,
  employees,
  tomorrowWIB,
  plus14DaysWIB,
}: {
  divisions: PublicDivision[];
  employees: PublicEmployee[];
  tomorrowWIB: string;
  plus14DaysWIB: string;
}) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [requestType, setRequestType] = useState<"OFF_REQUEST" | "SHIFT_SWAP">(
    "OFF_REQUEST"
  );
  const [targetEmployeeId, setTargetEmployeeId] = useState("");
  const [offTargetDate, setOffTargetDate] = useState(tomorrowWIB);
  const [swapTargetDate, setSwapTargetDate] = useState("");
  const [reason, setReason] = useState("");

  const [swappableDates, setSwappableDates] = useState<SwappableDateOption[]>(
    []
  );
  const [isLoadingSwappableDates, setIsLoadingSwappableDates] = useState(false);
  const [swappableDatesError, setSwappableDatesError] = useState<string | null>(
    null
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [requests, setRequests] = useState<ShiftRequestItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const regularEmployees = useMemo(
    () =>
      employees.filter(
        (emp) => emp.is_active && emp.name.trim().toUpperCase() !== "(BACKUP)"
      ),
    [employees]
  );

  const divisionMap = useMemo(
    () => new Map(divisions.map((div) => [div.id, div])),
    [divisions]
  );

  const employeeMap = useMemo(
    () => new Map(regularEmployees.map((emp) => [emp.id, emp])),
    [regularEmployees]
  );

  const groupedEmployees = useMemo(() => {
    const sortedDivisions = [...divisions].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    return sortedDivisions
      .map((division) => ({
        division,
        members: regularEmployees
          .filter((emp) => emp.division_id === division.id)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter((group) => group.members.length > 0);
  }, [divisions, regularEmployees]);

  const selectedEmployee = selectedEmployeeId
    ? employeeMap.get(selectedEmployeeId)
    : undefined;

  const swapCandidates = useMemo(() => {
    if (!selectedEmployee) return [];
    const sameDivision = regularEmployees
      .filter(
        (emp) =>
          emp.id !== selectedEmployee.id &&
          emp.division_id === selectedEmployee.division_id
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    const otherDivisions = regularEmployees
      .filter(
        (emp) =>
          emp.id !== selectedEmployee.id &&
          emp.division_id !== selectedEmployee.division_id
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    return [...sameDivision, ...otherDivisions];
  }, [regularEmployees, selectedEmployee]);

  useEffect(() => {
    try {
      const savedId = window.localStorage.getItem(STORAGE_KEY);
      if (savedId && employeeMap.has(savedId)) {
        setSelectedEmployeeId(savedId);
      }
    } catch {
      // Ignore storage read errors in restricted mobile browsers
    }
  }, [employeeMap]);

  const loadHistory = useCallback(async (employeeId: string) => {
    if (!employeeId) {
      setRequests([]);
      return;
    }

    setIsLoadingHistory(true);
    setHistoryError(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("shift_requests")
        .select(
          "id, employee_id, request_type, target_date, target_employee_id, reason, status, created_at"
        )
        .or(`employee_id.eq.${employeeId},target_employee_id.eq.${employeeId}`)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        setHistoryError(
          "Gagal memuat riwayat pengajuan. Pastikan koneksi internet lancar."
        );
        return;
      }

      setRequests(data ?? []);
    } catch {
      setHistoryError("Terjadi kesalahan saat memuat riwayat pengajuan.");
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  const loadSwappableDates = useCallback(async (employeeId: string) => {
    if (!employeeId) {
      setSwappableDates([]);
      setSwapTargetDate("");
      setSwappableDatesError(null);
      return;
    }

    setIsLoadingSwappableDates(true);
    setSwappableDatesError(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_crew_swappable_dates", {
        p_employee_id: employeeId,
      });

      if (error) {
        setSwappableDates([]);
        setSwapTargetDate("");
        setSwappableDatesError(
          "Gagal memuat jadwal masuk mendatang. Coba muat ulang halaman."
        );
        return;
      }

      const items = (data ?? []) as SwappableDateOption[];
      setSwappableDates(items);
      setSwapTargetDate((prev) =>
        items.some((item) => item.shift_date === prev) ? prev : ""
      );
    } catch {
      setSwappableDates([]);
      setSwapTargetDate("");
      setSwappableDatesError(
        "Terjadi kesalahan jaringan saat memuat jadwal masuk."
      );
    } finally {
      setIsLoadingSwappableDates(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEmployeeId) {
      try {
        window.localStorage.setItem(STORAGE_KEY, selectedEmployeeId);
      } catch {
        // Ignore storage write errors
      }
      void loadHistory(selectedEmployeeId);
    } else {
      setRequests([]);
    }
  }, [selectedEmployeeId, loadHistory]);

  useEffect(() => {
    if (requestType === "SHIFT_SWAP" && selectedEmployeeId) {
      void loadSwappableDates(selectedEmployeeId);
    } else if (!selectedEmployeeId) {
      setSwappableDates([]);
      setSwapTargetDate("");
      setSwappableDatesError(null);
    }
  }, [requestType, selectedEmployeeId, loadSwappableDates]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormFeedback(null);

    if (!selectedEmployeeId) {
      setFormFeedback({
        type: "error",
        message: "Silakan pilih nama Anda terlebih dahulu.",
      });
      return;
    }

    if (!/^\d{4}$/.test(pinCode.trim())) {
      setFormFeedback({
        type: "error",
        message:
          "Masukkan PIN 4 digit angka kamu sebelum mengirim pengajuan.",
      });
      return;
    }

    const effectiveTargetDate =
      requestType === "OFF_REQUEST" ? offTargetDate : swapTargetDate;

    if (!effectiveTargetDate) {
      setFormFeedback({
        type: "error",
        message:
          requestType === "SHIFT_SWAP"
            ? "Pilih tanggal jadwal masuk yang ingin ditukar."
            : "Pilih tanggal target pengajuan.",
      });
      return;
    }

    if (effectiveTargetDate < tomorrowWIB) {
      setFormFeedback({
        type: "error",
        message: "Pengajuan minimal dilakukan H-1 sebelum tanggal shift.",
      });
      return;
    }

    if (
      requestType === "OFF_REQUEST" &&
      effectiveTargetDate > plus14DaysWIB
    ) {
      setFormFeedback({
        type: "error",
        message:
          "Pengajuan Request OFF hanya tersedia hingga 14 hari ke depan (H+14 WIB).",
      });
      return;
    }

    if (requestType === "SHIFT_SWAP") {
      if (!targetEmployeeId) {
        setFormFeedback({
          type: "error",
          message: "Pilih rekan pengganti untuk pengajuan Tukar Shift.",
        });
        return;
      }
      if (targetEmployeeId === selectedEmployeeId) {
        setFormFeedback({
          type: "error",
          message: "Rekan pengganti tidak boleh sama dengan nama Anda.",
        });
        return;
      }
      if (!swappableDates.some((d) => d.shift_date === effectiveTargetDate)) {
        setFormFeedback({
          type: "error",
          message:
            "Tukar shift hanya bisa diajukan pada hari kamu terjadwal masuk kerja.",
        });
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("submit_verified_shift_request", {
        p_employee_id: selectedEmployeeId,
        p_pin_code: pinCode.trim(),
        p_request_type: requestType,
        p_target_date: effectiveTargetDate,
        // Generated Supabase RPC types require a non-null string for UUID param; RPC stores NULL for OFF_REQUEST.
        p_target_employee_id:
          requestType === "SHIFT_SWAP" ? targetEmployeeId : selectedEmployeeId,
        p_reason: reason.trim(),
      });

      if (error) {
        const msg =
          error.code === "P0001" && error.message
            ? error.message
            : error.message && !/fetch|network|jwt|schema/i.test(error.message)
              ? error.message
              : "Gagal mengirim pengajuan. Periksa data isian atau coba lagi.";
        setFormFeedback({
          type: "error",
          message: msg,
        });
        return;
      }

      setPinCode("");
      setReason("");
      if (requestType === "SHIFT_SWAP") {
        setTargetEmployeeId("");
        setSwapTargetDate("");
      }
      setFormFeedback({
        type: "success",
        message:
          "Pengajuan berhasil diverifikasi dan dikirim ke SPV! Pantau status persetujuannya di bawah.",
      });
      await loadHistory(selectedEmployeeId);
    } catch {
      setFormFeedback({
        type: "error",
        message: "Terjadi kesalahan jaringan saat mengirim pengajuan.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  let formattedOffDatePreview: string | null = null;
  if (requestType === "OFF_REQUEST" && offTargetDate) {
    try {
      formattedOffDatePreview = `${getIndonesianDayName(offTargetDate)}, ${formatIndonesianDate(offTargetDate)}`;
    } catch {
      formattedOffDatePreview = null;
    }
  }

  return (
    <div className="mx-auto w-full max-w-[520px] space-y-5 px-4 py-6 sm:py-8">
      {/* Header Portal Kru */}
      <header
        className="rounded-xl border border-border-subtle bg-card p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-md bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-brand">
              PORTAL KRU · XXI TSM RUNGKUT
            </span>
            <h1 className="mt-1.5 text-[20px] font-bold tracking-tight text-ink">
              Pengajuan Libur &amp; Tukar Shift
            </h1>
            <p className="mt-1 text-[13px] leading-snug text-ink-secondary">
              Ajukan <span className="font-semibold">Request OFF</span> atau{" "}
              <span className="font-semibold">Tukar Shift</span> dengan
              verifikasi PIN 4 digit. Minimal pengajuan{" "}
              <span className="font-semibold">H-1 WIB</span>.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <CalendarDays className="h-5 w-5" />
          </div>
        </div>
      </header>

      {/* Form Pengajuan */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-border-subtle bg-card p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        {formFeedback && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
              formFeedback.type === "error"
                ? "border-status-danger-border bg-status-danger-bg text-status-danger-text"
                : "border-status-success-border bg-status-success-bg text-status-success-text"
            }`}
          >
            {formFeedback.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{formFeedback.message}</span>
          </div>
        )}

        {/* Pilih Nama Sendiri */}
        <div className="space-y-1.5">
          <label
            htmlFor="crew-requester-select"
            className="block text-[13px] font-semibold text-ink"
          >
            Nama Anda
          </label>
          <select
            id="crew-requester-select"
            required
            disabled={isSubmitting}
            value={selectedEmployeeId}
            onChange={(e) => {
              setSelectedEmployeeId(e.target.value);
              setPinCode("");
              setSwapTargetDate("");
              if (e.target.value === targetEmployeeId) {
                setTargetEmployeeId("");
              }
              setFormFeedback(null);
            }}
            className="h-11 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[14px] font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">— Pilih Nama Kru —</option>
            {groupedEmployees.map(({ division, members }) => (
              <optgroup key={division.id} label={division.name}>
                {members.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Verifikasi PIN 4 Digit */}
        <div className="space-y-1.5">
          <label
            htmlFor="crew-pin-code"
            className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"
          >
            <KeyRound className="h-3.5 w-3.5 text-brand" />
            <span>PIN Keamanan (4 Digit Angka)</span>
          </label>
          <input
            id="crew-pin-code"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            autoComplete="off"
            required
            disabled={isSubmitting}
            value={pinCode}
            onChange={(e) =>
              setPinCode(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            placeholder="••••"
            className="h-11 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[16px] tracking-[0.3em] text-ink placeholder:tracking-widest placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <p className="text-[11.5px] text-ink-secondary">
            Lupa atau belum tahu PIN pribadi? Hubungi SPV TSM Rungkut untuk cek
            atau reset PIN di Master Data.
          </p>
        </div>

        {/* Pilih Jenis Pengajuan */}
        <div className="space-y-1.5">
          <span className="block text-[13px] font-semibold text-ink">
            Jenis Pengajuan
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setRequestType("OFF_REQUEST");
                setFormFeedback(null);
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13.5px] font-semibold transition-colors ${
                requestType === "OFF_REQUEST"
                  ? "border-brand bg-brand-soft text-brand ring-1 ring-brand/30"
                  : "border-border-subtle bg-card text-ink-secondary hover:bg-sunken"
              }`}
            >
              <CalendarOff className="h-4 w-4 shrink-0" />
              <span>Request OFF</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setRequestType("SHIFT_SWAP");
                setFormFeedback(null);
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13.5px] font-semibold transition-colors ${
                requestType === "SHIFT_SWAP"
                  ? "border-brand bg-brand-soft text-brand ring-1 ring-brand/30"
                  : "border-border-subtle bg-card text-ink-secondary hover:bg-sunken"
              }`}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" />
              <span>Tukar Shift</span>
            </button>
          </div>
        </div>

        {/* Mode OFF_REQUEST: Input Tanggal Terbatas H+1 s/d H+14 WIB */}
        {requestType === "OFF_REQUEST" ? (
          <div className="space-y-1.5">
            <label
              htmlFor="crew-target-date"
              className="block text-[13px] font-semibold text-ink"
            >
              Tanggal Libur yang Diajukan
            </label>
            <input
              id="crew-target-date"
              type="date"
              min={tomorrowWIB}
              max={plus14DaysWIB}
              required
              disabled={isSubmitting}
              value={offTargetDate}
              onChange={(e) => setOffTargetDate(e.target.value)}
              className="h-11 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[14px] text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-ink-secondary">
              {formattedOffDatePreview && (
                <span className="font-mono">
                  Hari:{" "}
                  <strong className="text-ink">{formattedOffDatePreview}</strong>
                </span>
              )}
              <span className="font-mono text-ink-muted tabular-nums">
                Batas WIB: {tomorrowWIB} s/d {plus14DaysWIB}
              </span>
            </div>
          </div>
        ) : (
          <>
            {/* Mode SHIFT_SWAP: Dropdown Khusus Tanggal Terjadwal Masuk >= H+1 WIB */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="crew-swap-date-select"
                  className="block text-[13px] font-semibold text-ink"
                >
                  Tanggal Shift Masuk yang Ditukar
                </label>
                {selectedEmployeeId && (
                  <button
                    type="button"
                    disabled={isLoadingSwappableDates || isSubmitting}
                    onClick={() => void loadSwappableDates(selectedEmployeeId)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand hover:underline disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isLoadingSwappableDates ? "animate-spin" : ""}`}
                    />
                    <span>Muat ulang</span>
                  </button>
                )}
              </div>

              {!selectedEmployeeId ? (
                <div className="rounded-lg border border-dashed border-border-strong bg-sunken/70 px-3 py-2.5 text-[12.5px] text-ink-secondary">
                  Pilih nama Anda di atas untuk melihat daftar hari masuk
                  mendatang yang bisa ditukar.
                </div>
              ) : isLoadingSwappableDates ? (
                <div className="flex h-11 items-center gap-2 rounded-lg border border-border-subtle bg-sunken/50 px-3 text-[13px] text-ink-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                  <span>Memeriksa jadwal masuk Anda...</span>
                </div>
              ) : swappableDatesError ? (
                <div className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-[12.5px] text-status-danger-text">
                  {swappableDatesError}
                </div>
              ) : swappableDates.length === 0 ? (
                <div className="rounded-lg border border-status-amber-text/20 bg-status-amber-bg px-3 py-2.5 text-[12.5px] leading-snug text-status-amber-text">
                  Belum ada jadwal masuk mendatang (minimal H-1 WIB) yang bisa
                  ditukar untuk Anda saat ini.
                </div>
              ) : (
                <select
                  id="crew-swap-date-select"
                  required
                  disabled={isSubmitting}
                  value={swapTargetDate}
                  onChange={(e) => setSwapTargetDate(e.target.value)}
                  className="h-11 w-full rounded-lg border border-border-subtle bg-card pl-3 font-mono text-[13.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                >
                  <option value="">— Pilih Tanggal Shift Masuk —</option>
                  {swappableDates.map((item) => (
                    <option key={item.shift_date} value={item.shift_date}>
                      {formatSwappableDateLabel(item)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Pilih Rekan Pengganti */}
            <div className="space-y-1.5">
              <label
                htmlFor="crew-swap-target-select"
                className="block text-[13px] font-semibold text-ink"
              >
                Rekan Pengganti
              </label>
              <select
                id="crew-swap-target-select"
                required
                disabled={isSubmitting || !selectedEmployeeId}
                value={targetEmployeeId}
                onChange={(e) => setTargetEmployeeId(e.target.value)}
                className="h-11 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[14px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-sunken"
              >
                <option value="">
                  {selectedEmployeeId
                    ? "— Pilih Rekan Pengganti —"
                    : "Pilih nama Anda dulu"}
                </option>
                {swapCandidates.map((emp) => {
                  const divName = divisionMap.get(emp.division_id)?.name ?? "";
                  return (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({divName})
                    </option>
                  );
                })}
              </select>
              <p className="text-[11.5px] text-ink-secondary">
                Pastikan sudah berkoordinasi dan sepakat dengan rekan pengganti
                sebelum mengirim pengajuan.
              </p>
            </div>
          </>
        )}

        {/* Alasan Singkat */}
        <div className="space-y-1.5">
          <label
            htmlFor="crew-reason"
            className="block text-[13px] font-semibold text-ink"
          >
            Alasan Singkat{" "}
            <span className="font-normal text-ink-muted">(Opsional)</span>
          </label>
          <textarea
            id="crew-reason"
            rows={2}
            maxLength={240}
            disabled={isSubmitting}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Acara keluarga / kontrol kesehatan / sudah sepakat tukar dengan rekan"
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-[13.5px] text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <button
          type="submit"
          disabled={
            isSubmitting ||
            (requestType === "SHIFT_SWAP" &&
              (!selectedEmployeeId ||
                isLoadingSwappableDates ||
                swappableDates.length === 0))
          }
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-65"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Memverifikasi &amp; Mengirim...</span>
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              <span>Kirim Pengajuan</span>
            </>
          )}
        </button>
      </form>

      {/* Riwayat Status Pengajuan Kru */}
      <section
        className="rounded-xl border border-border-subtle bg-card p-5"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-ink">
              Status Pengajuan Terbaru
            </h2>
            <p className="text-[12px] text-ink-secondary">
              {selectedEmployee
                ? `Riwayat milik ${selectedEmployee.name}`
                : "Pilih nama Anda untuk melihat status pengajuan"}
            </p>
          </div>

          {selectedEmployeeId && (
            <button
              type="button"
              disabled={isLoadingHistory}
              onClick={() => void loadHistory(selectedEmployeeId)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-card px-2.5 text-[12px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingHistory ? "animate-spin" : ""}`}
              />
              <span>Segarkan</span>
            </button>
          )}
        </div>

        {historyError && (
          <div className="mb-3 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-[12.5px] text-status-danger-text">
            {historyError}
          </div>
        )}

        {!selectedEmployeeId ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-sunken/60 px-4 py-6 text-center text-[13px] text-ink-secondary">
            Pilih nama Anda pada formulir di atas untuk memantau status
            pengajuan terbaru.
          </div>
        ) : isLoadingHistory && requests.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-6 text-[13px] text-ink-secondary">
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
            <span>Memuat riwayat pengajuan...</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-sunken/60 px-4 py-6 text-center text-[13px] text-ink-secondary">
            Belum ada pengajuan yang tercatat atas nama{" "}
            <strong className="text-ink">{selectedEmployee?.name}</strong>.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {requests.map((req) => {
              const statusInfo = getStatusDisplay(req.status);
              const StatusIcon = statusInfo.Icon;
              const requesterName =
                employeeMap.get(req.employee_id)?.name ?? "Kru";
              const partnerName = req.target_employee_id
                ? employeeMap.get(req.target_employee_id)?.name ?? "Rekan"
                : null;
              const isIncomingSwap =
                req.request_type === "SHIFT_SWAP" &&
                req.target_employee_id === selectedEmployeeId;

              return (
                <li
                  key={req.id}
                  className="rounded-lg border border-border-subtle bg-canvas/50 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                        req.request_type === "OFF_REQUEST"
                          ? "bg-status-danger-bg text-status-danger-text"
                          : "bg-brand-soft text-brand"
                      }`}
                    >
                      {req.request_type === "OFF_REQUEST"
                        ? "REQUEST OFF"
                        : "TUKAR SHIFT"}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${statusInfo.className}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      <span>{statusInfo.label}</span>
                    </span>
                  </div>

                  <div className="mt-2 font-mono text-[12.5px] font-bold text-ink tabular-nums">
                    {getIndonesianDayName(req.target_date)},{" "}
                    {formatIndonesianDate(req.target_date)}
                  </div>

                  {req.request_type === "SHIFT_SWAP" && partnerName && (
                    <p className="mt-1 text-[12.5px] text-ink-secondary">
                      {isIncomingSwap ? (
                        <>
                          Diajukan oleh{" "}
                          <strong className="text-ink">{requesterName}</strong>{" "}
                          untuk tukar shift dengan Anda
                        </>
                      ) : (
                        <>
                          Rekan pengganti:{" "}
                          <strong className="text-ink">{partnerName}</strong>
                        </>
                      )}
                    </p>
                  )}

                  {req.reason && (
                    <p className="mt-1 text-[12px] text-ink-secondary">
                      Alasan: &ldquo;{req.reason}&rdquo;
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="pb-4 text-center text-[12px] text-ink-muted">
        <Link href="/login" className="hover:text-brand hover:underline">
          Login Khusus Supervisor (SPV) →
        </Link>
      </footer>
    </div>
  );
}
