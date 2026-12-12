interface ShiftBadgeProps {
  shiftCode: string;
  branchCode?: string;
  homeBranchCode?: string;
  isAutoFilled?: boolean;
}

function getBadgeStyle(
  shiftCode: string,
  branchCode: string,
  homeBranchCode: string
): string {
  const normalizedCode = shiftCode.trim().toUpperCase();
  const normalizedBranch = branchCode.trim().toUpperCase();
  const normalizedHome = homeBranchCode.trim().toUpperCase();

  if (
    normalizedBranch !== normalizedHome &&
    normalizedCode !== "OFF" &&
    normalizedCode !== "X"
  ) {
    return "bg-shift-bko-bg text-shift-bko-text border border-shift-bko-text/20";
  }

  switch (normalizedCode) {
    case "P":
    case "P (GUIDE)":
      return "bg-shift-p-bg text-shift-p-text";
    case "M":
      return "bg-shift-m-bg text-shift-m-text";
    case "S":
      return "bg-shift-s-bg text-shift-s-text";
    case "HP":
    case "HP/S":
      return "bg-shift-hp-bg text-shift-hp-text";
    case "MOD":
    case "FULL":
      return "bg-shift-full-bg text-shift-full-text";
    case "OFF":
      return "bg-shift-off-bg text-shift-off-text";
    case "X":
      return "bg-shift-x-bg text-shift-x-text border border-border-subtle";
    default:
      return "bg-shift-bko-bg text-shift-bko-text border border-shift-bko-text/20";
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
  const isExternalBranch =
    trimmedBranch.toUpperCase() !== homeBranchCode.trim().toUpperCase() &&
    trimmedCode.toUpperCase() !== "OFF" &&
    trimmedCode.toUpperCase() !== "X";

  const displayLabel = isExternalBranch
    ? trimmedCode.toUpperCase() === trimmedBranch.toUpperCase()
      ? trimmedBranch
      : `${trimmedCode} • ${trimmedBranch}`
    : trimmedCode;

  return (
    <span
      className={`relative inline-flex min-h-[24px] min-w-[54px] items-center justify-center rounded-[6px] px-2 py-0.5 font-mono text-[12px] font-bold tracking-[0.01em] whitespace-nowrap ${getBadgeStyle(
        trimmedCode,
        trimmedBranch,
        homeBranchCode
      )}`}
    >
      {displayLabel}
      {isAutoFilled && (
        <span
          title="Diisi otomatis pola istirahat"
          className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-shift-hp-text"
        />
      )}
    </span>
  );
}
