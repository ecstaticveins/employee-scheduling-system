"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import {
  createBranchAction,
  createEmployeeAction,
  toggleBranchActiveAction,
  toggleEmployeeActiveAction,
  updateEmployeeAction,
  updateEmployeePinAction,
} from "@/app/(dashboard)/settings/actions";
import type { BranchRow, DivisionRow } from "@/store/useScheduleStore";
import type { Tables } from "@/types/database.types";
import { getShiftBadgeStyle } from "@/components/schedule/ShiftBadge";

type SettingsEmployeeRow = Tables<"employees">;

interface SettingsManagerProps {
  divisions: DivisionRow[];
  employees: SettingsEmployeeRow[];
  branches: BranchRow[];
}

type SettingsTab = "employees" | "branches";

interface EmployeeFormState {
  id?: string;
  name: string;
  jobdesk: string;
  division_id: string;
  is_backup: boolean;
  default_shift: string;
  sort_order: number;
  pin_code: string;
}

function generateRandomPin(exclude?: string): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = String(Math.floor(1000 + Math.random() * 9000));
    if (candidate !== exclude && candidate !== "1234") {
      return candidate;
    }
  }
  return "4829";
}

export function SettingsManager({
  divisions,
  employees,
  branches,
}: SettingsManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SettingsTab>("employees");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [employeeModal, setEmployeeModal] = useState<EmployeeFormState | null>(
    null
  );
  const [modalError, setModalError] = useState<string | null>(null);

  const [newBranchCode, setNewBranchCode] = useState("");
  const [newBranchName, setNewBranchName] = useState("");

  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const sortedDivisions = [...divisions].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const groupedEmployees = sortedDivisions.map((division) => ({
    division,
    members: employees
      .filter((emp) => emp.division_id === division.id)
      .sort((a, b) => a.sort_order - b.sort_order),
  }));

  const activeCrewCount = employees.filter((e) => e.is_active).length;
  const activeBranchCount = branches.filter((b) => b.is_active).length;

  function openAddEmployeeModal() {
    setModalError(null);
    const defaultDivisionId = sortedDivisions[0]?.id ?? "";
    const divisionMembers = employees.filter(
      (e) => e.division_id === defaultDivisionId
    );
    const nextOrder =
      divisionMembers.reduce((max, e) => Math.max(max, e.sort_order), 0) + 1;

    setEmployeeModal({
      name: "",
      jobdesk: "",
      division_id: defaultDivisionId,
      is_backup: false,
      default_shift: "",
      sort_order: nextOrder,
      pin_code: generateRandomPin(),
    });
  }

  function openEditEmployeeModal(emp: SettingsEmployeeRow) {
    setModalError(null);
    setEmployeeModal({
      id: emp.id,
      name: emp.name,
      jobdesk: emp.jobdesk,
      division_id: emp.division_id,
      is_backup: emp.is_backup,
      default_shift: emp.default_shift ?? "",
      sort_order: emp.sort_order,
      pin_code: emp.pin_code || "1234",
    });
  }

  function handleSaveEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employeeModal) return;
    setModalError(null);

    if (!employeeModal.is_backup && !/^\d{4}$/.test(employeeModal.pin_code.trim())) {
      setModalError("PIN portal kru wajib terdiri dari tepat 4 digit angka.");
      return;
    }

    const payload = {
      name: employeeModal.name,
      jobdesk: employeeModal.jobdesk,
      division_id: employeeModal.division_id,
      is_backup: employeeModal.is_backup,
      default_shift: employeeModal.default_shift || null,
      sort_order: Number(employeeModal.sort_order) || 1,
      pin_code: employeeModal.pin_code.trim() || "1234",
    };

    startTransition(async () => {
      const result = employeeModal.id
        ? await updateEmployeeAction(employeeModal.id, payload)
        : await createEmployeeAction(payload);

      if (result.error) {
        setModalError(result.error);
        return;
      }

      const actionLabel = employeeModal.id ? "diperbarui" : "ditambahkan";
      setEmployeeModal(null);
      setFeedback({
        type: "success",
        message: `Data kru "${payload.name.trim()}" berhasil ${actionLabel}.`,
      });
      router.refresh();
    });
  }

  function handleToggleEmployeeActive(emp: SettingsEmployeeRow) {
    setFeedback(null);
    setPendingKey(`emp_${emp.id}`);
    startTransition(async () => {
      const result = await toggleEmployeeActiveAction(emp.id, !emp.is_active);
      setPendingKey(null);
      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }
      setFeedback({
        type: "success",
        message: emp.is_active
          ? `${emp.name} dinonaktifkan. Riwayat shift lama tetap aman tersimpan.`
          : `${emp.name} diaktifkan kembali ke daftar kru aktif.`,
      });
      router.refresh();
    });
  }

  function handleQuickRandomizePin(emp: SettingsEmployeeRow) {
    if (emp.is_backup) return;
    const nextPin = generateRandomPin(emp.pin_code);
    setFeedback(null);
    setPendingKey(`pin_${emp.id}`);
    startTransition(async () => {
      const result = await updateEmployeePinAction(emp.id, nextPin);
      setPendingKey(null);
      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `PIN Portal baru untuk ${emp.name} berhasil disimpan: ${nextPin}`,
      });
      router.refresh();
    });
  }

  function handleCreateBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await createBranchAction({
        code: newBranchCode,
        name: newBranchName,
      });

      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }

      const addedCode = newBranchCode.trim().toUpperCase();
      setNewBranchCode("");
      setNewBranchName("");
      setFeedback({
        type: "success",
        message: `Cabang tujuan "${addedCode}" berhasil ditambahkan.`,
      });
      router.refresh();
    });
  }

  function handleToggleBranchActive(branch: BranchRow) {
    if (branch.is_home_branch) return;
    setFeedback(null);
    setPendingKey(`branch_${branch.code}`);

    startTransition(async () => {
      const result = await toggleBranchActiveAction(
        branch.code,
        !branch.is_active
      );
      setPendingKey(null);
      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }
      setFeedback({
        type: "success",
        message: branch.is_active
          ? `Cabang ${branch.code} dinonaktifkan dari pilihan luar cabang.`
          : `Cabang ${branch.code} diaktifkan kembali.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border-subtle bg-card p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab("employees");
              setFeedback(null);
            }}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] transition-colors ${
              activeTab === "employees"
                ? "bg-brand-soft font-semibold text-brand"
                : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Manajemen Kru</span>
            <span className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
              {activeCrewCount}/{employees.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("branches");
              setFeedback(null);
            }}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] transition-colors ${
              activeTab === "branches"
                ? "bg-brand-soft font-semibold text-brand"
                : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
            }`}
          >
            <Building2 className="h-4 w-4" />
            <span>Manajemen Cabang</span>
            <span className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
              {activeBranchCount}/{branches.length}
            </span>
          </button>
        </div>

        {activeTab === "employees" && (
          <button
            type="button"
            onClick={openAddEmployeeModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kru</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium ${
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

      {/* TAB 1: MANAJEMEN KRU */}
      {activeTab === "employees" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border-subtle bg-card px-4 py-2.5 text-[12.5px] text-ink-secondary">
            Menonaktifkan kru akan menyembunyikan namanya dari pembuatan jadwal
            minggu baru, namun{" "}
            <strong className="text-ink">
              tidak menghapus riwayat shift
            </strong>{" "}
            pada jadwal maupun analitik bulan sebelumnya.
          </div>

          {groupedEmployees.map(({ division, members }) => (
            <div
              key={division.id}
              className="overflow-hidden rounded-xl border border-border-subtle bg-card"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div className="flex items-center justify-between border-b border-border-subtle bg-banner px-4 py-2">
                <h2 className="text-[12px] font-bold uppercase tracking-wider text-ink">
                  {division.name}
                </h2>
                <span className="font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                  {members.filter((m) => m.is_active).length} aktif /{" "}
                  {members.length} total
                </span>
              </div>

              {members.length === 0 ? (
                <div className="px-4 py-5 text-[13px] text-ink-muted">
                  Belum ada kru pada divisi ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border-subtle bg-sunken text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                        <th className="w-16 px-3 py-2 text-center">Urut</th>
                        <th className="px-3 py-2">Nama Kru</th>
                        <th className="px-3 py-2">Jobdesk</th>
                        <th className="px-3 py-2">Tipe / Default Shift</th>
                        <th className="px-3 py-2">PIN Portal</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((emp) => {
                        const isRowPending = pendingKey === `emp_${emp.id}`;
                        const isPinPending = pendingKey === `pin_${emp.id}`;
                        return (
                          <tr
                            key={emp.id}
                            className={`border-b border-border-subtle last:border-b-0 ${
                              emp.is_active
                                ? "bg-card hover:bg-canvas/60"
                                : "bg-sunken/50 opacity-75"
                            }`}
                          >
                            <td className="px-3 py-2.5 text-center font-mono text-[12px] font-semibold text-ink-secondary tabular-nums">
                              #{emp.sort_order}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[13.5px] font-semibold text-ink">
                                  {emp.name}
                                </span>
                                {emp.is_backup && (
                                  <span className="rounded border border-border-subtle bg-shift-x-bg px-1.5 py-0.5 font-mono text-[10px] font-bold text-shift-x-text">
                                    BACKUP
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[13px] text-ink-secondary">
                              {emp.jobdesk}
                            </td>
                            <td className="px-3 py-2.5">
                              {emp.default_shift ? (
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${getShiftBadgeStyle(
                                    emp.default_shift
                                  )}`}
                                >
                                  {emp.default_shift}
                                </span>
                              ) : (
                                <span className="font-mono text-[11.5px] text-ink-muted">
                                  Reguler (Kosong)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {emp.is_backup ? (
                                <span className="font-mono text-[11.5px] text-ink-muted">
                                  —
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-sunken px-2 py-0.5 font-mono text-[12px] font-bold tracking-wider text-ink tabular-nums">
                                    <KeyRound className="h-3 w-3 text-ink-secondary" />
                                    <span>{emp.pin_code}</span>
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    title={`Acak PIN baru untuk ${emp.name}`}
                                    onClick={() => handleQuickRandomizePin(emp)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border-subtle bg-card px-2 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-sunken hover:text-ink disabled:opacity-50"
                                  >
                                    {isPinPending ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <RefreshCw className="h-3 w-3" />
                                    )}
                                    <span>Acak</span>
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                  emp.is_active
                                    ? "bg-status-success-bg text-status-success-text"
                                    : "bg-status-danger-bg text-status-danger-text"
                                }`}
                              >
                                {emp.is_active ? "AKTIF" : "NONAKTIF"}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => openEditEmployeeModal(emp)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-subtle bg-card px-2.5 text-[12px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleToggleEmployeeActive(emp)
                                  }
                                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                    emp.is_active
                                      ? "border-status-danger-border bg-status-danger-bg text-status-danger-text hover:bg-status-danger-text hover:text-white"
                                      : "border-status-success-border bg-status-success-bg text-status-success-text hover:bg-status-success-text hover:text-white"
                                  }`}
                                >
                                  {isRowPending ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Power className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {emp.is_active ? "Nonaktifkan" : "Aktifkan"}
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: MANAJEMEN CABANG */}
      {activeTab === "branches" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateBranch}
            className="rounded-xl border border-border-subtle bg-card p-4 sm:p-5"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <h2 className="text-[15px] font-bold text-ink">
              Tambah Cabang Tujuan Luar Cabang
            </h2>
            <p className="mt-0.5 text-[12.5px] text-ink-secondary">
              Cabang baru akan muncul di dropdown Quick-Picker saat menugaskan
              kru ke luar TSM Rungkut.
            </p>

            <div className="mt-3.5 grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
              <div className="space-y-1">
                <label
                  htmlFor="branch-code-input"
                  className="block text-[12px] font-medium text-ink"
                >
                  Kode Cabang
                </label>
                <input
                  id="branch-code-input"
                  type="text"
                  maxLength={10}
                  required
                  disabled={isPending}
                  value={newBranchCode}
                  onChange={(e) =>
                    setNewBranchCode(e.target.value.toUpperCase())
                  }
                  placeholder="cth: PTC"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13px] font-semibold uppercase text-ink placeholder:font-normal placeholder:normal-case placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="branch-name-input"
                  className="block text-[12px] font-medium text-ink"
                >
                  Nama Bioskop Cabang
                </label>
                <input
                  id="branch-name-input"
                  type="text"
                  maxLength={100}
                  required
                  disabled={isPending}
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="cth: XXI Pakuwon Trade Center"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                {isPending && !pendingKey ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>Tambah Cabang</span>
              </button>
            </div>
          </form>

          <div
            className="overflow-hidden rounded-xl border border-border-subtle bg-card"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border-subtle bg-sunken text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                    <th className="w-28 px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Nama Cabang</th>
                    <th className="px-4 py-2.5">Kategori</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => {
                    const isRowPending = pendingKey === `branch_${branch.code}`;
                    return (
                      <tr
                        key={branch.code}
                        className={`border-b border-border-subtle last:border-b-0 ${
                          branch.is_active
                            ? "bg-card hover:bg-canvas/60"
                            : "bg-sunken/50 opacity-75"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md px-2.5 py-0.5 font-mono text-[12px] font-bold ${
                              branch.is_home_branch
                                ? "bg-brand-soft text-brand"
                                : "bg-shift-bko-bg text-shift-bko-text"
                            }`}
                          >
                            {branch.code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[13.5px] font-semibold text-ink">
                          {branch.name}
                        </td>
                        <td className="px-4 py-3">
                          {branch.is_home_branch ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-[11.5px] font-semibold text-brand">
                              <Lock className="h-3 w-3" />
                              Home Branch (Terkunci)
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-shift-bko-bg px-2 py-0.5 text-[11.5px] font-semibold text-shift-bko-text">
                              Luar Cabang
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              branch.is_active
                                ? "bg-status-success-bg text-status-success-text"
                                : "bg-status-danger-bg text-status-danger-text"
                            }`}
                          >
                            {branch.is_active ? "AKTIF" : "NONAKTIF"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {branch.is_home_branch ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                              <Lock className="h-3 w-3" />
                              Terkunci
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleBranchActive(branch)}
                              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                branch.is_active
                                  ? "border-status-danger-border bg-status-danger-bg text-status-danger-text hover:bg-status-danger-text hover:text-white"
                                  : "border-status-success-border bg-status-success-bg text-status-success-text hover:bg-status-success-text hover:text-white"
                              }`}
                            >
                              {isRowPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Power className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {branch.is_active ? "Nonaktifkan" : "Aktifkan"}
                              </span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT KRU */}
      {employeeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isPending) {
              setEmployeeModal(null);
            }
          }}
        >
          <div
            className="w-full max-w-[460px] rounded-xl border border-border-subtle bg-card p-6"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="employee-modal-title"
                  className="text-[17px] font-bold text-ink"
                >
                  {employeeModal.id ? "Edit Data Kru" : "Tambah Kru Baru"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-secondary">
                  Atur divisi, posisi jobdesk, urutan tampil, dan default shift.
                </p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setEmployeeModal(null)}
                aria-label="Tutup modal"
                className="rounded-lg p-1 text-ink-muted hover:bg-sunken hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-3.5">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-[12.5px] text-status-danger-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="emp-name"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Nama Kru
                  </label>
                  <input
                    id="emp-name"
                    type="text"
                    required
                    disabled={isPending}
                    value={employeeModal.name}
                    onChange={(e) =>
                      setEmployeeModal({
                        ...employeeModal,
                        name: e.target.value,
                      })
                    }
                    placeholder="cth: CACA atau (BACKUP)"
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="emp-jobdesk"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Jobdesk
                  </label>
                  <input
                    id="emp-jobdesk"
                    type="text"
                    required
                    disabled={isPending}
                    value={employeeModal.jobdesk}
                    onChange={(e) =>
                      setEmployeeModal({
                        ...employeeModal,
                        jobdesk: e.target.value,
                      })
                    }
                    placeholder="cth: Cashier, Commies, Guide"
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="emp-division"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Divisi
                  </label>
                  <select
                    id="emp-division"
                    value={employeeModal.division_id}
                    disabled={isPending}
                    onChange={(e) =>
                      setEmployeeModal({
                        ...employeeModal,
                        division_id: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    {sortedDivisions.map((div) => (
                      <option key={div.id} value={div.id}>
                        {div.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="emp-sort-order"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Urutan Tampil
                  </label>
                  <input
                    id="emp-sort-order"
                    type="number"
                    min={1}
                    required
                    disabled={isPending}
                    value={employeeModal.sort_order}
                    onChange={(e) =>
                      setEmployeeModal({
                        ...employeeModal,
                        sort_order: Number(e.target.value) || 1,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13px] text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="emp-default-shift"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Default Shift (Saat Buat Jadwal)
                  </label>
                  <select
                    id="emp-default-shift"
                    value={employeeModal.default_shift}
                    disabled={isPending}
                    onChange={(e) =>
                      setEmployeeModal({
                        ...employeeModal,
                        default_shift: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">Kosong (Diisi manual)</option>
                    <option value="FULL">FULL (Security)</option>
                    <option value="X">X (Slot Backup)</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-sunken px-3 py-2 text-[12.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={employeeModal.is_backup}
                      disabled={isPending}
                      onChange={(e) =>
                        setEmployeeModal({
                          ...employeeModal,
                          is_backup: e.target.checked,
                          default_shift:
                            e.target.checked && !employeeModal.default_shift
                              ? "X"
                              : employeeModal.default_shift,
                        })
                      }
                      className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
                    />
                    <span>Tandai sebagai Slot (BACKUP)</span>
                  </label>
                </div>
              </div>

              {!employeeModal.is_backup && (
                <div className="space-y-1">
                  <label
                    htmlFor="emp-pin-code"
                    className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-brand" />
                    <span>PIN Portal Kru (4 Digit Angka)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="emp-pin-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      required={!employeeModal.is_backup}
                      disabled={isPending}
                      value={employeeModal.pin_code}
                      onChange={(e) =>
                        setEmployeeModal({
                          ...employeeModal,
                          pin_code: e.target.value
                            .replace(/\D/g, "")
                            .slice(0, 4),
                        })
                      }
                      placeholder="4 digit angka"
                      className="h-9 flex-1 rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13.5px] font-bold tracking-[0.2em] text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        setEmployeeModal({
                          ...employeeModal,
                          pin_code: generateRandomPin(employeeModal.pin_code),
                        })
                      }
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-sunken px-3 text-[12.5px] font-semibold text-ink-secondary transition-colors hover:bg-card hover:text-ink disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Acak PIN</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-ink-secondary">
                    Dipakai kru saat mengajukan libur / tukar shift di halaman{" "}
                    <span className="font-mono">/request</span>.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setEmployeeModal(null)}
                  className="h-9 rounded-lg border border-border-subtle bg-card px-3.5 text-[13px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
                >
                  {isPending && !pendingKey ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Data Kru</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
