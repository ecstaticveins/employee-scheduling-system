import type { ScheduleStatus } from "@/app/(dashboard)/schedule/actions";

const STATUS_STYLES: Record<
  ScheduleStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "DRAFT",
    className:
      "bg-sunken text-ink-secondary border border-border-subtle",
  },
  REVIEW_AM: {
    label: "REVIEW AM",
    className:
      "bg-status-warn-bg text-status-warn-text border border-status-warn-text/20",
  },
  APPROVED: {
    label: "APPROVED",
    className:
      "bg-status-success-bg text-status-success-text border border-status-success-border",
  },
};

export function normalizeScheduleStatus(status: string): ScheduleStatus {
  if (status === "REVIEW_AM" || status === "APPROVED") {
    return status;
  }
  return "DRAFT";
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = normalizeScheduleStatus(status);
  const config = STATUS_STYLES[normalized];

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${config.className}`}
    >
      {config.label}
    </span>
  );
}
