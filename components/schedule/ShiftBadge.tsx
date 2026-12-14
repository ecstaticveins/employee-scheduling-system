interface ShiftBadgeProps {
  shiftCode: string;
  branchCode?: string;
  homeBranchCode?: string;
  isAutoFilled?: boolean;
}

export interface ShiftLegendItem {
  code: string;
  label: string;
}

export const SHIFT_LEGEND_ITEMS: ShiftLegendItem[] = [
  { code: "P", label: "Pagi" },
  { code: "P (Guide)", label: "Guide" },
  { code: "M", label: "Mid" },
  { code: "HP", label: "Half Pagi" },
  { code: "S", label: "Closing" },
  { code: "HP/S", label: "Pemulihan" },
  { code: "MOD", label: "Duty" },
  { code: "FULL", label: "Full Day" },
  { code: "OFF", label: "Libur" },
  { code: "X", label: "Backup" },
];

/**
 * Single source of truth for the 10 curated high-contrast solid shift styles.
 */
export function getShiftBadgeStyle(shiftCode: string): string {
  switch (shiftCode.trim().toUpperCase()) {
    case "P":
      return "bg-shift-p-bg text-shift-p-text border border-shift-p-border";
    case "P (GUIDE)":
      return "bg-shift-pguide-bg text-shift-pguide-text border border-shift-pguide-border";
    case "M":
      return "bg-shift-m-bg text-shift-m-text border border-shift-m-border";
    case "HP":
      return "bg-shift-hp-bg text-shift-hp-text border border-shift-hp-border";
    case "S":
      return "bg-shift-s-bg text-shift-s-text border border-shift-s-border";
    case "HP/S":
      return "bg-shift-hps-bg text-shift-hps-text border border-shift-hps-border";
    case "MOD":
      return "bg-shift-mod-bg text-shift-mod-text border border-shift-mod-border";
    case "FULL":
      return "bg-shift-full-bg text-shift-full-text border border-shift-full-border";
    case "OFF":
      return "bg-shift-off-bg text-shift-off-text border border-shift-off-border";
    case "X":
      return "bg-shift-x-bg text-shift-x-text border border-shift-x-border";
    default:
      return "bg-shift-bko-bg text-shift-bko-text border border-shift-bko-text/25";
  }
}

export function ShiftBadge({
  shiftCode,
  branchCode = "TSM",
  homeBranchCode = "TSM",
  isAutoFilled = false,
}: ShiftBadgeProps) {
  const trimmedCode = shiftCode.trim();
  const trimmedBranch = branchCode.trim();
  const normalizedCode = trimmedCode.toUpperCase();
  const normalizedBranch = trimmedBranch.toUpperCase();
  const normalizedHome = homeBranchCode.trim().toUpperCase();

  const isExternalBranch =
    normalizedBranch !== normalizedHome &&
    normalizedCode !== "OFF" &&
    normalizedCode !== "X";

  const isPureBranchCode =
    isExternalBranch && normalizedCode === normalizedBranch;

  const badgeClass = isPureBranchCode
    ? "bg-shift-bko-bg text-shift-bko-text border border-shift-bko-text/25"
    : getShiftBadgeStyle(trimmedCode);

  return (
    <span
      className={`relative inline-flex min-h-[24px] min-w-[54px] items-center justify-center rounded-[6px] px-2 py-0.5 font-mono text-[12px] font-bold tracking-[0.01em] whitespace-nowrap ${badgeClass}`}
    >
      <span>{isPureBranchCode ? trimmedBranch : trimmedCode}</span>
      {isExternalBranch && !isPureBranchCode && (
        <span className="ml-1.5 inline-flex items-center rounded-[4px] border border-ink/20 bg-white px-1 py-[1px] text-[9px] leading-none font-extrabold tracking-wide text-ink">
          {trimmedBranch}
        </span>
      )}
      {isAutoFilled && (
        <span
          title="Diisi otomatis pola istirahat"
          className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-white ring-1 ring-ink/35"
        />
      )}
    </span>
  );
}

interface ShiftLegendProps {
  compact?: boolean;
  homeBranchCode?: string;
}

export function ShiftLegend({
  compact = false,
  homeBranchCode = "TSM",
}: ShiftLegendProps) {
  return (
    <div
      className={`flex flex-wrap items-center rounded-xl border border-border-subtle bg-card ${
        compact ? "gap-x-3 gap-y-1.5 px-3.5 py-2.5" : "gap-x-3.5 gap-y-2 px-4 py-3"
      }`}
    >
      <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-ink-secondary">
        Keterangan Kode:
      </span>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {SHIFT_LEGEND_ITEMS.map((item) => (
          <div key={item.code} className="inline-flex items-center gap-1.5">
            <span
              className={`inline-flex min-h-[20px] min-w-[28px] items-center justify-center rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none whitespace-nowrap ${getShiftBadgeStyle(
                item.code
              )}`}
            >
              {item.code}
            </span>
            <span className="text-[11.5px] font-medium text-ink-secondary">
              = {item.label}
            </span>
          </div>
        ))}

        <div className="inline-flex items-center gap-1.5">
          <span className="inline-flex min-h-[20px] items-center gap-1 rounded-[5px] border border-shift-s-border bg-shift-s-bg px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none text-shift-s-text whitespace-nowrap">
            <span>S</span>
            <span className="rounded-[3px] border border-ink/20 bg-white px-1 py-[1px] text-[8.5px] font-extrabold text-ink">
              RYL
            </span>
          </span>
          <span className="text-[11.5px] font-medium text-ink-secondary">
            = Luar Cabang ({homeBranchCode})
          </span>
        </div>
      </div>
    </div>
  );
}
