"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Briefcase,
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
  createJobdeskAction,
  toggleBranchActiveAction,
  toggleEmployeeActiveAction,
  toggleJobdeskActiveAction,
  updateEmployeeAction,
  updateEmployeePinAction,
  updateJobdeskAction,
} from "@/app/(dashboard)/settings/actions";
import type {
  BranchRow,
  DivisionRow,
  JobdeskRow,
} from "@/store/useScheduleStore";
import type { Tables } from "@/types/database.types";
import { getShiftBadgeStyle } from "@/components/schedule/ShiftBadge";

type SettingsEmployeeRow = Tables<"employees">;

interface SettingsManagerProps {
  divisions: DivisionRow[];
  jobdesks: JobdeskRow[];
  employees: SettingsEmployeeRow[];
  branches: BranchRow[];
}

type SettingsTab = "employees" | "jobdesks" | "branches";

interface EmployeeFormState {
  id?: string;
  name: string;
  jobdesk: string;
  jobdesk_id: string;
  division_id: string;
  is_backup: boolean;
  default_shift: string;
  sort_order: number;
  pin_code: string;
}

interface JobdeskFormState {
  id?: string;
  name: string;
  hierarchy_rank: number;
  employment_type: string;
  supervisor_role: "" | "LEAD" | "SUPPORT";
  default_division_name: string;
  can_cover_guide: boolean;
  baking_priority: "" | "1" | "2";
  default_shift_hint: string;
  is_outlet_schedulable: boolean;
}

const EMPLOYMENT_GROUPS: {
  key: string;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    key: "MANAGEMENT",
    label: "Manajemen & Pimpinan",
    shortLabel: "Management",
    badgeClass: "border-brand/25 bg-brand-soft text-brand",
  },
  {
    key: "SUPERVISORY",
    label: "Supervisory",
    shortLabel: "Supervisory",
    badgeClass: "border-brand/25 bg-brand-soft text-brand",
  },
  {
    key: "COORDINATOR",
    label: "Koordinator Lini",
    shortLabel: "Koordinator",
    badgeClass:
      "border-status-amber-text/20 bg-status-amber-bg text-status-amber-text",
  },
  {
    key: "CREW",
    label: "Crew Operasional",
    shortLabel: "Crew",
    badgeClass: "border-border-subtle bg-sunken text-ink-secondary",
  },
  {
    key: "DAILY_WORKER",
    label: "Daily Worker",
    shortLabel: "Daily Worker",
    badgeClass:
      "border-status-warn-text/25 bg-status-warn-bg text-status-warn-text",
  },
  {
    key: "OUTSOURCING",
    label: "Outsourcing",
    shortLabel: "Outsourcing",
    badgeClass: "border-border-subtle bg-sunken text-ink-muted",
  },
];

const EMPLOYMENT_GROUP_MAP = new Map(
  EMPLOYMENT_GROUPS.map((g) => [g.key, g])
);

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
  jobdesks,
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
  const [jobdeskModal, setJobdeskModal] = useState<JobdeskFormState | null>(
    null
  );
  const [modalError, setModalError] = useState<string | null>(null);

  const [newBranchCode, setNewBranchCode] = useState("");
  const [newBranchName, setNewBranchName] = useState("");

  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const sortedDivisions = useMemo(
    () => [...divisions].sort((a, b) => a.sort_order - b.sort_order),
    [divisions]
  );

  const sortedJobdesks = useMemo(
    () =>
      [...jobdesks].sort(
        (a, b) =>
          a.hierarchy_rank - b.hierarchy_rank || a.name.localeCompare(b.name)
      ),
    [jobdesks]
  );

  const jobdeskById = useMemo(
    () => new Map(sortedJobdesks.map((j) => [j.id, j])),
    [sortedJobdesks]
  );

  const jobdeskByName = useMemo(
    () =>
      new Map(sortedJobdesks.map((j) => [j.name.trim().toUpperCase(), j])),
    [sortedJobdesks]
  );

  const schedulableJobdesks = useMemo(
    () =>
      sortedJobdesks.filter((j) => j.is_active && j.is_outlet_schedulable),
    [sortedJobdesks]
  );

  const groupedSchedulableJobdesks = useMemo(
    () =>
      EMPLOYMENT_GROUPS.map((group) => ({
        group,
        items: schedulableJobdesks.filter(
          (j) => j.employment_type === group.key
        ),
      })).filter((entry) => entry.items.length > 0),
    [schedulableJobdesks]
  );

  const groupedEmployees = sortedDivisions.map((division) => ({
    division,
    members: employees
      .filter((emp) => emp.division_id === division.id)
      .sort((a, b) => a.sort_order - b.sort_order),
  }));

  const activeCrewCount = employees.filter((e) => e.is_active).length;
  const activeJobdeskCount = jobdesks.filter((j) => j.is_active).length;
  const activeBranchCount = branches.filter((b) => b.is_active).length;

  const employeeCountByJobdeskId = useMemo(() => {
    const map = new Map<string, number>();
    for (const emp of employees) {
      if (!emp.is_active) continue;
      const matched =
        (emp.jobdesk_id ? jobdeskById.get(emp.jobdesk_id) : undefined) ??
        jobdeskByName.get(emp.jobdesk.trim().toUpperCase());
      if (matched) {
        map.set(matched.id, (map.get(matched.id) ?? 0) + 1);
      }
    }
    return map;
  }, [employees, jobdeskById, jobdeskByName]);

  function getNextOrderForDivision(divisionId: string): number {
    const divisionMembers = employees.filter(
      (e) => e.division_id === divisionId
    );
    return (
      divisionMembers.reduce((max, e) => Math.max(max, e.sort_order), 0) + 1
    );
  }

  function openAddEmployeeModal() {
    setModalError(null);
    const defaultDivisionId = sortedDivisions[0]?.id ?? "";

    setEmployeeModal({
      name: "",
      jobdesk: "",
      jobdesk_id: "",
      division_id: defaultDivisionId,
      is_backup: false,
      default_shift: "",
      sort_order: getNextOrderForDivision(defaultDivisionId),
      pin_code: generateRandomPin(),
    });
  }

  function openEditEmployeeModal(emp: SettingsEmployeeRow) {
    setModalError(null);
    const matchedJob =
      (emp.jobdesk_id ? jobdeskById.get(emp.jobdesk_id) : undefined) ??
      jobdeskByName.get(emp.jobdesk.trim().toUpperCase());

    setEmployeeModal({
      id: emp.id,
      name: emp.name,
      jobdesk: matchedJob?.name ?? emp.jobdesk,
      jobdesk_id: matchedJob?.id ?? "",
      division_id: emp.division_id,
      is_backup: emp.is_backup,
      default_shift: emp.default_shift ?? "",
      sort_order: emp.sort_order,
      pin_code: emp.pin_code || "1234",
    });
  }

  function handleEmployeeJobdeskSelect(nextJobdeskId: string) {
    if (!employeeModal) return;
    const prevJob = employeeModal.jobdesk_id
      ? jobdeskById.get(employeeModal.jobdesk_id)
      : undefined;
    const nextJob = jobdeskById.get(nextJobdeskId);

    if (!nextJob) {
      setEmployeeModal({
        ...employeeModal,
        jobdesk_id: "",
        jobdesk: "",
      });
      return;
    }

    let nextDivisionId = employeeModal.division_id;
    let nextSortOrder = employeeModal.sort_order;

    if (nextJob.default_division_name) {
      const targetDiv = sortedDivisions.find(
        (d) =>
          d.name.trim().toUpperCase() ===
          nextJob.default_division_name!.trim().toUpperCase()
      );
      const isAdding = !employeeModal.id;
      const prevDivWasDefault =
        prevJob?.default_division_name &&
        sortedDivisions.some(
          (d) =>
            d.id === employeeModal.division_id &&
            d.name.trim().toUpperCase() ===
              prevJob.default_division_name!.trim().toUpperCase()
        );

      if (targetDiv && (isAdding || prevDivWasDefault)) {
        nextDivisionId = targetDiv.id;
        if (isAdding) {
          nextSortOrder = getNextOrderForDivision(targetDiv.id);
        }
      }
    }

    let nextDefaultShift = employeeModal.default_shift;
    if (!employeeModal.is_backup) {
      const isAdding = !employeeModal.id;
      const wasPrevJobDefaultShift =
        (prevJob?.default_shift_hint ?? "") === employeeModal.default_shift;
      if (isAdding || wasPrevJobDefaultShift) {
        nextDefaultShift = nextJob.default_shift_hint ?? "";
      }
    }

    setEmployeeModal({
      ...employeeModal,
      jobdesk_id: nextJob.id,
      jobdesk: nextJob.name,
      division_id: nextDivisionId,
      sort_order: nextSortOrder,
      default_shift: nextDefaultShift,
    });
  }

  function handleSaveEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employeeModal) return;
    setModalError(null);

    if (!employeeModal.jobdesk_id && !employeeModal.jobdesk.trim()) {
      setModalError("Harap pilih posisi jobdesk karyawan terlebih dahulu.");
      return;
    }

    if (!employeeModal.is_backup && !/^\d{4}$/.test(employeeModal.pin_code.trim())) {
      setModalError("PIN portal kru wajib terdiri dari tepat 4 digit angka.");
      return;
    }

    const payload = {
      name: employeeModal.name,
      jobdesk: employeeModal.jobdesk,
      jobdesk_id: employeeModal.jobdesk_id || null,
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

  function openAddJobdeskModal() {
    setModalError(null);
    const maxRank = sortedJobdesks.reduce(
      (max, j) => Math.max(max, j.hierarchy_rank),
      0
    );
    setJobdeskModal({
      name: "",
      hierarchy_rank: maxRank > 0 ? maxRank + 1 : 80,
      employment_type: "CREW",
      supervisor_role: "",
      default_division_name: "",
      can_cover_guide: false,
      baking_priority: "",
      default_shift_hint: "",
      is_outlet_schedulable: true,
    });
  }

  function openEditJobdeskModal(jobdesk: JobdeskRow) {
    setModalError(null);
    setJobdeskModal({
      id: jobdesk.id,
      name: jobdesk.name,
      hierarchy_rank: jobdesk.hierarchy_rank,
      employment_type: jobdesk.employment_type,
      supervisor_role:
        jobdesk.supervisor_role === "LEAD" ||
        jobdesk.supervisor_role === "SUPPORT"
          ? jobdesk.supervisor_role
          : "",
      default_division_name: jobdesk.default_division_name ?? "",
      can_cover_guide: jobdesk.can_cover_guide,
      baking_priority:
        jobdesk.baking_priority === 1
          ? "1"
          : jobdesk.baking_priority === 2
            ? "2"
            : "",
      default_shift_hint: jobdesk.default_shift_hint ?? "",
      is_outlet_schedulable: jobdesk.is_outlet_schedulable,
    });
  }

  function handleSaveJobdesk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!jobdeskModal) return;
    setModalError(null);

    const payload = {
      name: jobdeskModal.name,
      hierarchy_rank: Number(jobdeskModal.hierarchy_rank) || 80,
      employment_type: jobdeskModal.employment_type,
      supervisor_role:
        jobdeskModal.supervisor_role === "LEAD" ||
        jobdeskModal.supervisor_role === "SUPPORT"
          ? jobdeskModal.supervisor_role
          : null,
      default_division_name: jobdeskModal.default_division_name || null,
      can_cover_guide: jobdeskModal.can_cover_guide,
      baking_priority:
        jobdeskModal.baking_priority === "1"
          ? 1
          : jobdeskModal.baking_priority === "2"
            ? 2
            : null,
      default_shift_hint: jobdeskModal.default_shift_hint || null,
      is_outlet_schedulable: jobdeskModal.is_outlet_schedulable,
    };

    startTransition(async () => {
      const result = jobdeskModal.id
        ? await updateJobdeskAction(jobdeskModal.id, payload)
        : await createJobdeskAction(payload);

      if (result.error) {
        setModalError(result.error);
        return;
      }

      const actionLabel = jobdeskModal.id ? "diperbarui" : "ditambahkan";
      setJobdeskModal(null);
      setFeedback({
        type: "success",
        message: `Master jobdesk "${payload.name.trim()}" berhasil ${actionLabel}.`,
      });
      router.refresh();
    });
  }

  function handleToggleJobdeskActive(jobdesk: JobdeskRow) {
    setFeedback(null);
    setPendingKey(`jd_${jobdesk.id}`);
    startTransition(async () => {
      const result = await toggleJobdeskActiveAction(
        jobdesk.id,
        !jobdesk.is_active
      );
      setPendingKey(null);
      if (result.error) {
        setFeedback({ type: "error", message: result.error });
        return;
      }
      setFeedback({
        type: "success",
        message: jobdesk.is_active
          ? `Jobdesk "${jobdesk.name}" dinonaktifkan dari pilihan tambah kru.`
          : `Jobdesk "${jobdesk.name}" diaktifkan kembali.`,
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
              setActiveTab("jobdesks");
              setFeedback(null);
            }}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] transition-colors ${
              activeTab === "jobdesks"
                ? "bg-brand-soft font-semibold text-brand"
                : "font-medium text-ink-secondary hover:bg-sunken hover:text-ink"
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>Master Jobdesk</span>
            <span className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
              {activeJobdeskCount}/{jobdesks.length}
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

        {activeTab === "jobdesks" && (
          <button
            type="button"
            onClick={openAddJobdeskModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Jobdesk</span>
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
                              {(() => {
                                const matchedJob =
                                  (emp.jobdesk_id
                                    ? jobdeskById.get(emp.jobdesk_id)
                                    : undefined) ??
                                  jobdeskByName.get(
                                    emp.jobdesk.trim().toUpperCase()
                                  );
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>
                                      {matchedJob?.name ?? emp.jobdesk}
                                    </span>
                                    {matchedJob?.supervisor_role === "LEAD" && (
                                      <span className="rounded border border-brand/25 bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">
                                        LEAD SPV
                                      </span>
                                    )}
                                    {matchedJob?.supervisor_role ===
                                      "SUPPORT" && (
                                      <span className="rounded border border-border-subtle bg-sunken px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                                        SUPPORT SPV
                                      </span>
                                    )}
                                    {matchedJob?.employment_type ===
                                      "DAILY_WORKER" && (
                                      <span className="rounded border border-status-warn-text/20 bg-status-warn-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-warn-text">
                                        DW
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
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

      {/* TAB 2: MASTER JOBDESK */}
      {activeTab === "jobdesks" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border-subtle bg-card px-4 py-2.5 text-[12.5px] text-ink-secondary">
            Daftar posisi resmi diurutkan dari hirarki tertinggi (rank kecil) ke
            terendah. Peran{" "}
            <strong className="text-ink">Lead SPV / Support SPV</strong>,{" "}
            <strong className="text-ink">Cover Guide</strong>, dan{" "}
            <strong className="text-ink">Prioritas Baking</strong> di sini
            otomatis dibaca oleh Auto-Fill &amp; Analitik tanpa perlu ubah kode.
          </div>

          <div
            className="overflow-hidden rounded-xl border border-border-subtle bg-card"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border-subtle bg-sunken text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                    <th className="w-16 px-3 py-2.5 text-center">Rank</th>
                    <th className="px-3 py-2.5">Nama Jobdesk</th>
                    <th className="px-3 py-2.5">Level</th>
                    <th className="px-3 py-2.5">Aturan Auto-Fill &amp; Analitik</th>
                    <th className="px-3 py-2.5">Default Divisi</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedJobdesks.map((jd) => {
                    const groupMeta = EMPLOYMENT_GROUP_MAP.get(
                      jd.employment_type
                    );
                    const assignedCount =
                      employeeCountByJobdeskId.get(jd.id) ?? 0;
                    const isRowPending = pendingKey === `jd_${jd.id}`;

                    return (
                      <tr
                        key={jd.id}
                        className={`border-b border-border-subtle last:border-b-0 ${
                          jd.is_active
                            ? "bg-card hover:bg-canvas/60"
                            : "bg-sunken/50 opacity-75"
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-[12px] font-bold text-ink-secondary tabular-nums">
                          #{jd.hierarchy_rank}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-semibold text-ink">
                              {jd.name}
                            </span>
                            {assignedCount > 0 && (
                              <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink-secondary tabular-nums">
                                {assignedCount} kru
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              groupMeta?.badgeClass ??
                              "border-border-subtle bg-sunken text-ink-secondary"
                            }`}
                          >
                            {groupMeta?.shortLabel ?? jd.employment_type}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {jd.supervisor_role === "LEAD" && (
                              <span className="rounded border border-brand/25 bg-brand-soft px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-brand">
                                Lead SPV
                              </span>
                            )}
                            {jd.supervisor_role === "SUPPORT" && (
                              <span className="rounded border border-border-subtle bg-sunken px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink-secondary">
                                Support SPV
                              </span>
                            )}
                            {jd.can_cover_guide && (
                              <span className="rounded border border-shift-pguide-border/25 bg-status-amber-bg px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-status-amber-text">
                                Cover Guide
                              </span>
                            )}
                            {jd.baking_priority === 1 && (
                              <span className="rounded border border-status-success-border bg-status-success-bg px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-status-success-text">
                                Baking #1
                              </span>
                            )}
                            {jd.baking_priority === 2 && (
                              <span className="rounded border border-border-subtle bg-sunken px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-ink-secondary">
                                Baking #2
                              </span>
                            )}
                            {jd.default_shift_hint && (
                              <span className="rounded border border-border-subtle bg-card px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-ink">
                                Default {jd.default_shift_hint}
                              </span>
                            )}
                            {!jd.is_outlet_schedulable && (
                              <span className="rounded border border-border-subtle bg-sunken px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-ink-muted">
                                Non-Roster Outlet
                              </span>
                            )}
                            {jd.employment_type === "DAILY_WORKER" && (
                              <span className="rounded border border-status-warn-text/20 bg-status-warn-bg px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-status-warn-text">
                                Bebas Penalti Fairness
                              </span>
                            )}
                            {!jd.supervisor_role &&
                              !jd.can_cover_guide &&
                              !jd.baking_priority &&
                              !jd.default_shift_hint &&
                              jd.is_outlet_schedulable &&
                              jd.employment_type !== "DAILY_WORKER" && (
                                <span className="text-[11.5px] text-ink-muted">
                                  Reguler
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[12px] text-ink-secondary">
                          {jd.default_division_name ?? "Bebas (Pilih manual)"}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              jd.is_active
                                ? "bg-status-success-bg text-status-success-text"
                                : "bg-status-danger-bg text-status-danger-text"
                            }`}
                          >
                            {jd.is_active ? "AKTIF" : "NONAKTIF"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => openEditJobdeskModal(jd)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-subtle bg-card px-2.5 text-[12px] font-medium text-ink-secondary hover:bg-sunken hover:text-ink disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleJobdeskActive(jd)}
                              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                                jd.is_active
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
                                {jd.is_active ? "Nonaktifkan" : "Aktifkan"}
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
          </div>
        </div>
      )}

      {/* TAB 3: MANAJEMEN CABANG */}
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
                  <select
                    id="emp-jobdesk"
                    required
                    disabled={isPending}
                    value={employeeModal.jobdesk_id}
                    onChange={(e) =>
                      handleEmployeeJobdeskSelect(e.target.value)
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">— Pilih Jobdesk —</option>
                    {employeeModal.jobdesk_id &&
                      !schedulableJobdesks.some(
                        (j) => j.id === employeeModal.jobdesk_id
                      ) && (
                        <optgroup label="Tersimpan Saat Ini">
                          <option value={employeeModal.jobdesk_id}>
                            {employeeModal.jobdesk} (Non-roster/Nonaktif)
                          </option>
                        </optgroup>
                      )}
                    {groupedSchedulableJobdesks.map(({ group, items }) => (
                      <optgroup key={group.key} label={group.label}>
                        {items.map((jd) => (
                          <option key={jd.id} value={jd.id}>
                            {jd.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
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
      {/* MODAL TAMBAH / EDIT MASTER JOBDESK */}
      {jobdeskModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="jobdesk-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isPending) {
              setJobdeskModal(null);
            }
          }}
        >
          <div
            className="max-h-[92vh] w-full max-w-[520px] overflow-y-auto rounded-xl border border-border-subtle bg-card p-6"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="jobdesk-modal-title"
                  className="text-[17px] font-bold text-ink"
                >
                  {jobdeskModal.id
                    ? "Edit Master Jobdesk"
                    : "Tambah Master Jobdesk"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-secondary">
                  Atur hirarki posisi dan aturan otomatis untuk Auto-Fill &amp;
                  Analitik.
                </p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setJobdeskModal(null)}
                aria-label="Tutup modal jobdesk"
                className="rounded-lg p-1 text-ink-muted hover:bg-sunken hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveJobdesk} className="space-y-3.5">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-[12.5px] text-status-danger-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                <div className="space-y-1">
                  <label
                    htmlFor="jd-name"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Nama Jobdesk
                  </label>
                  <input
                    id="jd-name"
                    type="text"
                    required
                    disabled={isPending}
                    value={jobdeskModal.name}
                    onChange={(e) =>
                      setJobdeskModal({ ...jobdeskModal, name: e.target.value })
                    }
                    placeholder="cth: Assistant Manager, Cashier"
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="jd-rank"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Rank Hirarki
                  </label>
                  <input
                    id="jd-rank"
                    type="number"
                    min={1}
                    max={999}
                    required
                    disabled={isPending}
                    value={jobdeskModal.hierarchy_rank}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        hierarchy_rank: Number(e.target.value) || 80,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card px-3 font-mono text-[13px] text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="jd-employment-type"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Level / Tipe Kepegawaian
                  </label>
                  <select
                    id="jd-employment-type"
                    value={jobdeskModal.employment_type}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        employment_type: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    {EMPLOYMENT_GROUPS.map((group) => (
                      <option key={group.key} value={group.key}>
                        {group.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="jd-default-division"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Default Divisi (Saran Form)
                  </label>
                  <select
                    id="jd-default-division"
                    value={jobdeskModal.default_division_name}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        default_division_name: e.target.value,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">Bebas (Tidak dikunci)</option>
                    {sortedDivisions.map((div) => (
                      <option key={div.id} value={div.name}>
                        {div.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="jd-supervisor-role"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Peran Supervisor Auto-Fill
                  </label>
                  <select
                    id="jd-supervisor-role"
                    value={jobdeskModal.supervisor_role}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        supervisor_role: e.target.value as
                          | ""
                          | "LEAD"
                          | "SUPPORT",
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">Bukan Supervisor</option>
                    <option value="LEAD">Lead SPV (Pemegang Outlet)</option>
                    <option value="SUPPORT">
                      Support SPV (Penutup Celah)
                    </option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="jd-baking-priority"
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    Prioritas Tugas BAKING (Cafe)
                  </label>
                  <select
                    id="jd-baking-priority"
                    value={jobdeskModal.baking_priority}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        baking_priority: e.target.value as "" | "1" | "2",
                      })
                    }
                    className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">Tidak / Cadangan Terakhir</option>
                    <option value="1">
                      Prioritas 1 (Utama: Commies/Mixo)
                    </option>
                    <option value="2">
                      Prioritas 2 (Cadangan: Cashier)
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="jd-default-shift"
                  className="block text-[12.5px] font-medium text-ink"
                >
                  Saran Default Shift Saat Tambah Kru
                </label>
                <select
                  id="jd-default-shift"
                  value={jobdeskModal.default_shift_hint}
                  disabled={isPending}
                  onChange={(e) =>
                    setJobdeskModal({
                      ...jobdeskModal,
                      default_shift_hint: e.target.value,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border-subtle bg-card pl-3 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                >
                  <option value="">Kosong (Diisi reguler)</option>
                  <option value="FULL">FULL (Security)</option>
                </select>
              </div>

              <div className="space-y-2 rounded-lg border border-border-subtle bg-sunken/50 p-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={jobdeskModal.can_cover_guide}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        can_cover_guide: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
                  />
                  <span>
                    Boleh ditugaskan cover <strong>P (Guide)</strong> saat
                    slot Guide kurang
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={jobdeskModal.is_outlet_schedulable}
                    disabled={isPending}
                    onChange={(e) =>
                      setJobdeskModal({
                        ...jobdeskModal,
                        is_outlet_schedulable: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
                  />
                  <span>
                    Tampilkan di dropdown pilihan jobdesk kru (hilangkan centang
                    untuk level Regional/Area seperti RM &amp; AM)
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setJobdeskModal(null)}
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
                    <span>Simpan Jobdesk</span>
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
