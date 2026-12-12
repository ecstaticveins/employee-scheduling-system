"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarOff,
  Check,
  CheckCircle2,
  Inbox,
  Loader2,
  X,
} from "lucide-react";
import { resolveShiftRequestAction } from "@/app/(dashboard)/schedule/actions";
import { formatIndonesianDate, getIndonesianDayName } from "@/lib/date-utils";
import {
  entryMapKey,
  useScheduleStore,
  type EmployeeRow,
} from "@/store/useScheduleStore";
import type { Tables } from "@/types/database.types";

export type ShiftRequestRow = Tables<"shift_requests">;

interface ShiftRequestsPanelProps {
  initialStatus: string;
  employees: EmployeeRow[];
  initialRequests: ShiftRequestRow[];
}

export function ShiftRequestsPanel({
  initialStatus,
  employees,
  initialRequests,
}: ShiftRequestsPanelProps) {
  const storeScheduleStatus = useScheduleStore((s) => s.schedule?.status);
  const effectiveStatus = storeScheduleStatus ?? initialStatus;
  const isLocked = effectiveStatus === "APPROVED";

  const [requests, setRequests] = useState<ShiftRequestRow[]>(initialRequests);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));

  function handleDecision(
    request: ShiftRequestRow,
    decision: "APPROVED" | "REJECTED"
  ) {
    if (isLocked) return;
    setFeedback(null);
    setProcessingId(request.id);

    startTransition(async () => {
      const result = await resolveShiftRequestAction({
        requestId: request.id,
        status: decision,
      });

      setProcessingId(null);

      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }

      setRequests((prev) => prev.filter((item) => item.id !== request.id));

      const requesterName =
        employeeMap.get(request.employee_id)?.name ?? "Karyawan";

      if (decision === "REJECTED") {
        setFeedback({
          type: "success",
          message: `Pengajuan ${
            request.request_type === "OFF_REQUEST" ? "Request OFF" : "Tukar Shift"
          } milik ${requesterName} ditolak.`,
        });
        return;
      }

      const store = useScheduleStore.getState();

      if (request.request_type === "OFF_REQUEST") {
        store.setCellShift({
          employeeId: request.employee_id,
          shiftDate: request.target_date,
          shiftCode: "OFF",
        });

        setFeedback({
          type: "success",
          message: `Request OFF ${requesterName} (${request.target_date}) disetujui. Sel matriks diperbarui ke OFF & pola istirahat dijalankan.`,
        });
        return;
      }

      // SHIFT_SWAP approved: swap entries on target_date if at least one is already scheduled
      if (request.request_type === "SHIFT_SWAP" && request.target_employee_id) {
        const entryA =
          store.entries[entryMapKey(request.employee_id, request.target_date)];
        const entryB =
          store.entries[
            entryMapKey(request.target_employee_id, request.target_date)
          ];
        const partnerName =
          employeeMap.get(request.target_employee_id)?.name ?? "Rekan";

        if (entryA?.shift_code || entryB?.shift_code) {
          if (entryB?.shift_code) {
            store.setCellShift({
              employeeId: request.employee_id,
              shiftDate: request.target_date,
              shiftCode: entryB.shift_code,
              branchCode: entryB.branch_code,
            });
          } else {
            store.clearCellShift(request.employee_id, request.target_date);
          }

          if (entryA?.shift_code) {
            store.setCellShift({
              employeeId: request.target_employee_id,
              shiftDate: request.target_date,
              shiftCode: entryA.shift_code,
              branchCode: entryA.branch_code,
            });
          } else {
            store.clearCellShift(
              request.target_employee_id,
              request.target_date
            );
          }

          setFeedback({
            type: "success",
            message: `Tukar shift ${requesterName} ↔ ${partnerName} (${request.target_date}) disetujui dan langsung ditukar di matriks.`,
          });
        } else {
          setFeedback({
            type: "success",
            message: `Tukar shift ${requesterName} ↔ ${partnerName} (${request.target_date}) disetujui. Isi shift kedua kru di matriks jika belum terisi.`,
          });
        }
      }
    });
  }

  return (
    <div
      className="rounded-xl border border-border-subtle bg-card px-4 py-3"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg ${
              requests.length > 0
                ? "bg-brand-soft text-brand"
                : "bg-sunken text-ink-muted"
            }`}
          >
            <Inbox className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[13.5px] font-bold text-ink">
                Pengajuan Kru Periode Ini
              </h2>
              {requests.length > 0 ? (
                <span className="inline-flex items-center rounded-md bg-status-warn-bg px-2 py-0.5 font-mono text-[11px] font-bold text-status-warn-text tabular-nums">
                  {requests.length} PENDING
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-sunken px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
                  0 PENDING
                </span>
              )}
            </div>
            {requests.length === 0 && (
              <p className="text-[12px] text-ink-secondary">
                Tidak ada pengajuan Request OFF atau Tukar Shift yang menunggu
                persetujuan pada minggu ini.
              </p>
            )}
          </div>
        </div>

        <span className="font-mono text-[11px] text-ink-muted">
          Portal Kru: /request
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] font-medium ${
            feedback.type === "error"
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-text"
              : "border-status-success-border bg-status-success-bg text-status-success-text"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {requests.length > 0 && (
        <ul className="mt-3 divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas/40">
          {requests.map((req) => {
            const requester = employeeMap.get(req.employee_id);
            const partner = req.target_employee_id
              ? employeeMap.get(req.target_employee_id)
              : undefined;
            const isRowBusy = isPending && processingId === req.id;

            return (
              <li
                key={req.id}
                className="flex flex-col gap-2.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${
                        req.request_type === "OFF_REQUEST"
                          ? "bg-status-danger-bg text-status-danger-text"
                          : "bg-brand-soft text-brand"
                      }`}
                    >
                      {req.request_type === "OFF_REQUEST" ? (
                        <CalendarOff className="h-3 w-3" />
                      ) : (
                        <ArrowLeftRight className="h-3 w-3" />
                      )}
                      <span>
                        {req.request_type === "OFF_REQUEST"
                          ? "REQUEST OFF"
                          : "TUKAR SHIFT"}
                      </span>
                    </span>

                    <span className="text-[13px] font-bold text-ink">
                      {requester?.name ?? "Karyawan"}
                    </span>

                    {req.request_type === "SHIFT_SWAP" && partner && (
                      <span className="text-[12.5px] font-medium text-ink-secondary">
                        ↔ <strong className="text-ink">{partner.name}</strong>
                      </span>
                    )}

                    <span className="font-mono text-[11.5px] font-semibold text-brand tabular-nums">
                      {getIndonesianDayName(req.target_date)},{" "}
                      {formatIndonesianDate(req.target_date)}
                    </span>
                  </div>

                  {req.reason && (
                    <p className="text-[12px] text-ink-secondary">
                      Alasan: &ldquo;{req.reason}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPending || isLocked}
                    title={
                      isLocked
                        ? "Buka revisi jadwal terlebih dahulu untuk memproses pengajuan"
                        : "Tolak pengajuan"
                    }
                    onClick={() => handleDecision(req, "REJECTED")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-status-danger-border bg-status-danger-bg px-2.5 text-[12px] font-semibold text-status-danger-text transition-colors hover:bg-status-danger-text hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRowBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <X className="h-3.5 w-3.5" />
                    )}
                    <span>Tolak</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPending || isLocked}
                    title={
                      isLocked
                        ? "Buka revisi jadwal terlebih dahulu untuk menyetujui pengajuan"
                        : req.request_type === "OFF_REQUEST"
                          ? "Setujui dan langsung isi OFF di matriks"
                          : "Setujui tukar shift"
                    }
                    onClick={() => handleDecision(req, "APPROVED")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-status-success-text px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRowBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>Setujui</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
