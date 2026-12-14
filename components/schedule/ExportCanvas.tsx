import { forwardRef } from "react";
import {
  formatIndonesianDateRange,
  getISODayOfWeek,
  getIndonesianDayName,
  getWeekDatesISO,
  parseISODateUTC,
} from "@/lib/date-utils";
import { calculateDailyHeadcount } from "@/lib/schedule-engine";
import {
  entryMapKey,
  taskMapKey,
  toEngineEmployees,
  toEngineEntries,
  type DivisionRow,
  type EmployeeRow,
  type ScheduleRow,
  type StoreDailyTask,
  type StoreShiftEntry,
} from "@/store/useScheduleStore";
import { SHIFT_LEGEND_ITEMS } from "@/components/schedule/ShiftBadge";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const SHORT_WEEKDAYS: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

function formatShortDate(dateStr: string): string {
  const date = parseISODateUTC(dateStr);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
}

function formatCompactDayName(dateStr: string): string {
  const day = getISODayOfWeek(dateStr);
  return SHORT_WEEKDAYS[day] ?? getIndonesianDayName(dateStr);
}

function formatStatusLabel(status: string): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case "APPROVED":
      return {
        label: "APPROVED",
        bg: "#DCFCE7",
        text: "#15803D",
        border: "#86EFAC",
      };
    case "REVIEW_AM":
      return {
        label: "REVIEW AM",
        bg: "#FEF3C7",
        text: "#B45309",
        border: "#FDE68A",
      };
    default:
      return {
        label: "DRAFT",
        bg: "#F1F5F9",
        text: "#334155",
        border: "#CBD5E1",
      };
  }
}

interface ExportCellTheme {
  bg: string;
  text: string;
  fontWeight: number;
  label: string;
  branchTag?: string;
}

/**
 * High-legibility WCAG-verified full-cell pastel surface tokens paired with
 * deep hue-matched text anchors so phone/WhatsApp compression keeps codes crisp.
 */
function getExportCellTheme(params: {
  shiftCode?: string;
  branchCode?: string;
  homeBranchCode: string;
  zebraBg: string;
}): ExportCellTheme {
  const { shiftCode, branchCode = "TSM", homeBranchCode, zebraBg } = params;
  const trimmedCode = (shiftCode ?? "").trim();
  const normalizedCode = trimmedCode.toUpperCase();
  const trimmedBranch = branchCode.trim();
  const normalizedBranch = trimmedBranch.toUpperCase();
  const normalizedHome = homeBranchCode.trim().toUpperCase();

  if (!trimmedCode) {
    return {
      bg: zebraBg,
      text: "#CBD5E1",
      fontWeight: 500,
      label: "—",
    };
  }

  const isExternalBranch =
    normalizedBranch !== "" &&
    normalizedBranch !== normalizedHome &&
    normalizedCode !== "OFF" &&
    normalizedCode !== "X";

  const isPureBranchCode =
    isExternalBranch && normalizedCode === normalizedBranch;

  if (isPureBranchCode) {
    return {
      bg: "#FFEDD5",
      text: "#9A3412",
      fontWeight: 700,
      label: trimmedBranch,
    };
  }

  const branchTag = isExternalBranch ? trimmedBranch : undefined;

  switch (normalizedCode) {
    case "P":
      return {
        bg: "#E0F2FE",
        text: "#0369A1",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "P (GUIDE)":
      return {
        bg: "#FFEDD5",
        text: "#C2410C",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "M":
      return {
        bg: "#FEF3C7",
        text: "#B45309",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "HP":
      return {
        bg: "#CCFBF1",
        text: "#0F766E",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "S":
      return {
        bg: "#E0E7FF",
        text: "#3730A3",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "HP/S":
      return {
        bg: "#EDE9FE",
        text: "#6D28D9",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "MOD":
      return {
        bg: "#DCFCE7",
        text: "#15803D",
        fontWeight: 800,
        label: trimmedCode,
        branchTag,
      };
    case "FULL":
      return {
        bg: "#F1F5F9",
        text: "#334155",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
    case "OFF":
      return {
        bg: "#FEE2E2",
        text: "#B91C1C",
        fontWeight: 800,
        label: trimmedCode,
      };
    case "X":
      return {
        bg: "#F8FAFC",
        text: "#94A3B8",
        fontWeight: 500,
        label: trimmedCode,
      };
    default:
      return {
        bg: "#FFEDD5",
        text: "#9A3412",
        fontWeight: 700,
        label: trimmedCode,
        branchTag,
      };
  }
}

export interface ExportCanvasProps {
  schedule: ScheduleRow;
  divisions: DivisionRow[];
  employees: EmployeeRow[];
  entries: Record<string, StoreShiftEntry>;
  dailyTasks: Record<string, StoreDailyTask>;
  homeBranchCode: string;
  showDetails?: boolean;
}

export const ExportCanvas = forwardRef<HTMLDivElement, ExportCanvasProps>(
  function ExportCanvas(
    {
      schedule,
      divisions,
      employees,
      entries,
      dailyTasks,
      homeBranchCode,
      showDetails = true,
    },
    ref
  ) {
    const canvasWidth = showDetails ? 1200 : 820;
    const firstColWidth = showDetails ? "214px" : "156px";
    const rekapColWidth = "96px";

    const weekDates = getWeekDatesISO(schedule.start_date);
    const activeEmployees = employees.filter((emp) => emp.is_active);
    const employeeById = new Map(activeEmployees.map((emp) => [emp.id, emp]));

    const groupedDivisions = [...divisions]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((division) => ({
        division,
        members: activeEmployees
          .filter((emp) => emp.division_id === division.id)
          .sort((a, b) => a.sort_order - b.sort_order),
      }))
      .filter((group) => group.members.length > 0);

    const hasCafeDivision = groupedDivisions.some(
      ({ division }) => division.name.trim().toUpperCase() === "CAFE"
    );

    const engineEmployees = toEngineEmployees(activeEmployees, divisions);
    const engineEntries = toEngineEntries(entries);
    const dailyHeadcounts = calculateDailyHeadcount({
      dates: weekDates,
      employees: engineEmployees,
      entries: engineEntries,
      homeBranchCode,
    });

    const statusMeta = formatStatusLabel(schedule.status);
    const dateRangeLabel = formatIndonesianDateRange(
      schedule.start_date,
      schedule.end_date
    );

    const renderBakingRow = () => (
      <tr
        style={{
          backgroundColor: "#FFFBEB",
          borderTop: "1px solid #CBD5E1",
        }}
      >
        <th
          style={{
            padding: showDetails ? "8px 12px" : "8px 10px",
            textAlign: "left",
            borderRight: "1px solid #CBD5E1",
            boxShadow: "inset 3px 0 0 #D97706",
            fontSize: showDetails ? "11.5px" : "12px",
            fontWeight: 700,
            color: "#92400E",
            backgroundColor: "#FFFBEB",
          }}
        >
          BAKING (CAFE)
        </th>
        {weekDates.map((date, idx) => {
          const task = dailyTasks[taskMapKey(date, "BAKING")];
          const emp = task?.employee_id
            ? employeeById.get(task.employee_id)
            : undefined;
          return (
            <td
              key={date}
              style={{
                padding: "7px 4px",
                textAlign: "center",
                borderRight:
                  showDetails || idx < weekDates.length - 1
                    ? "1px solid #CBD5E1"
                    : "none",
                fontSize: showDetails ? "11.5px" : "12px",
                fontWeight: 700,
                color: emp ? "#0F172A" : "#94A3B8",
                backgroundColor: "#FFFBEB",
              }}
            >
              {emp ? emp.name : "—"}
            </td>
          );
        })}
        {showDetails && (
          <td
            style={{
              padding: "6px",
              textAlign: "center",
              fontFamily: "var(--font-jetbrains-mono), monospace",
              fontSize: "11px",
              color: "#92400E",
              fontWeight: 700,
              backgroundColor: "#FFFBEB",
            }}
          >
            PIC Harian
          </td>
        )}
      </tr>
    );

    const renderColumnHeaders = () => (
      <thead>
        <tr
          style={{
            backgroundColor: "#F1F5F9",
            borderBottom: "1px solid #CBD5E1",
          }}
        >
          <th
            style={{
              width: firstColWidth,
              padding: showDetails ? "8px 12px" : "7px 10px",
              textAlign: "left",
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              color: "#475569",
              borderRight: "1px solid #CBD5E1",
              backgroundColor: "#F1F5F9",
            }}
          >
            {showDetails ? "Karyawan / Jobdesk" : "Karyawan"}
          </th>
          {weekDates.map((date, idx) => {
            const isWeekend = getISODayOfWeek(date) >= 6;
            return (
              <th
                key={date}
                style={{
                  padding: showDetails ? "7px 6px" : "6px 4px",
                  textAlign: "center",
                  backgroundColor: isWeekend ? "#EEF2FF" : "#F1F5F9",
                  borderRight:
                    showDetails || idx < weekDates.length - 1
                      ? "1px solid #CBD5E1"
                      : "none",
                }}
              >
                <div
                  style={{
                    fontSize: showDetails ? "12px" : "12px",
                    fontWeight: 700,
                    color: isWeekend ? "#3730A3" : "#0F172A",
                    lineHeight: 1.2,
                  }}
                >
                  {formatCompactDayName(date)}
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                    fontSize: "11px",
                    fontWeight: 600,
                    color: isWeekend ? "#4F46E5" : "#475569",
                    fontVariantNumeric: "tabular-nums",
                    marginTop: "1px",
                  }}
                >
                  {formatShortDate(date)}
                </div>
              </th>
            );
          })}
          {showDetails && (
            <th
              style={{
                width: rekapColWidth,
                padding: "7px 6px",
                textAlign: "center",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: "#475569",
                backgroundColor: "#F1F5F9",
              }}
            >
              Rekap
            </th>
          )}
        </tr>
      </thead>
    );

    return (
      <div
        ref={ref}
        style={{
          width: `${canvasWidth}px`,
          minWidth: `${canvasWidth}px`,
          maxWidth: `${canvasWidth}px`,
          backgroundColor: "#F8FAFC",
          color: "#0F172A",
          padding: showDetails ? "24px 28px" : "20px",
          boxSizing: "border-box",
          fontFamily:
            "var(--font-poppins), ui-sans-serif, system-ui, sans-serif",
        }}
      >
        {/* Header Modern */}
        <div
          style={{
            display: "flex",
            alignItems: showDetails ? "flex-start" : "center",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: showDetails ? "16px" : "14px",
            paddingBottom: showDetails ? "12px" : "10px",
            borderBottom: "1px solid #CBD5E1",
          }}
        >
          <div>
            {showDetails && (
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  color: "#4F46E5",
                  textTransform: "uppercase",
                }}
              >
                DOKUMEN OPERASIONAL MINGGUAN · CABANG {homeBranchCode}
              </div>
            )}
            <h1
              style={{
                fontSize: showDetails ? "20px" : "17px",
                fontWeight: 700,
                color: "#0F172A",
                margin: showDetails ? "3px 0 0 0" : 0,
                letterSpacing: "-0.02em",
              }}
            >
              JADWAL KERJA KRU — XXI TRANSMART RUNGKUT
            </h1>
            <div
              style={{
                marginTop: "3px",
                fontSize: showDetails ? "13px" : "12.5px",
                color: "#475569",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>
                Periode:{" "}
                <strong style={{ color: "#0F172A" }}>{dateRangeLabel}</strong>
              </span>
              {showDetails && (
                <>
                  <span style={{ color: "#CBD5E1" }}>|</span>
                  <span
                    style={{
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      fontSize: "11.5px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {schedule.start_date} s/d {schedule.end_date}
                  </span>
                </>
              )}
            </div>
          </div>

          {showDetails ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "5px",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "4px 12px",
                  borderRadius: "6px",
                  backgroundColor: statusMeta.bg,
                  color: statusMeta.text,
                  border: `1px solid ${statusMeta.border}`,
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                }}
              >
                STATUS: {statusMeta.label}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  color: "#64748B",
                }}
              >
                Format Persetujuan Area Manager
              </span>
            </div>
          ) : (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "10px",
                borderRadius: "8px",
                border: "1px solid #CBD5E1",
                backgroundColor: "#FFFFFF",
                padding: "5px 10px",
                fontSize: "11px",
                fontWeight: 600,
                color: "#475569",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  color: "#B91C1C",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "2px",
                    backgroundColor: "#FEE2E2",
                    border: "1px solid #FCA5A5",
                    display: "inline-block",
                  }}
                />
                OFF = Libur
              </span>
              <span style={{ color: "#CBD5E1" }}>·</span>
              <span>XXI {homeBranchCode}</span>
            </div>
          )}
        </div>

        {/* Kartu Divisi Terpisah dengan Header Hari Berulang */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: showDetails ? "14px" : "12px",
          }}
        >
          {groupedDivisions.map(({ division, members }) => {
            const isCafeDivision =
              division.name.trim().toUpperCase() === "CAFE";

            return (
              <div
                key={division.id}
                style={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #CBD5E1",
                  borderRadius: "10px",
                  overflow: "hidden",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                }}
              >
                {/* Header Kartu Divisi */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: showDetails ? "7px 12px" : "6px 10px",
                    backgroundColor: "#F8FAFC",
                    borderBottom: "1px solid #CBD5E1",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        width: "4px",
                        height: "14px",
                        borderRadius: "99px",
                        backgroundColor: "#4F46E5",
                      }}
                    />
                    <span
                      style={{
                        fontSize: showDetails ? "12.5px" : "12.5px",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "#0F172A",
                      }}
                    >
                      {division.name}
                    </span>
                  </div>

                  {showDetails && (
                    <span
                      style={{
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#64748B",
                      }}
                    >
                      {members.length} personel
                    </span>
                  )}
                </div>

                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    tableLayout: "fixed",
                  }}
                >
                  {renderColumnHeaders()}

                  <tbody>
                    {members.map((employee, memberIdx) => {
                      let masukCount = 0;
                      let offCount = 0;

                      for (const date of weekDates) {
                        const cell = entries[entryMapKey(employee.id, date)];
                        const code =
                          cell?.shift_code.trim().toUpperCase() ?? "";
                        if (!code || code === "X") continue;
                        if (code === "OFF") offCount += 1;
                        else masukCount += 1;
                      }

                      const zebraBg =
                        memberIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
                      const isLastMemberWithoutBaking =
                        !isCafeDivision && memberIdx === members.length - 1;

                      return (
                        <tr
                          key={employee.id}
                          style={{
                            borderBottom: isLastMemberWithoutBaking
                              ? "none"
                              : "1px solid #CBD5E1",
                          }}
                        >
                          <th
                            style={{
                              padding: showDetails ? "6px 12px" : "7px 10px",
                              textAlign: "left",
                              borderRight: "1px solid #CBD5E1",
                              fontWeight: 400,
                              backgroundColor: zebraBg,
                            }}
                          >
                            <div
                              style={{
                                fontSize: showDetails ? "12.5px" : "13px",
                                fontWeight: employee.is_backup ? 600 : 700,
                                color: employee.is_backup
                                  ? "#64748B"
                                  : "#0F172A",
                                lineHeight: 1.25,
                              }}
                            >
                              {employee.name}
                            </div>
                            {showDetails && (
                              <div
                                style={{
                                  fontSize: "10.5px",
                                  color: "#475569",
                                  lineHeight: 1.2,
                                  marginTop: "1px",
                                }}
                              >
                                {employee.jobdesk}
                              </div>
                            )}
                          </th>

                          {weekDates.map((date, colIdx) => {
                            const cell = entries[entryMapKey(employee.id, date)];
                            const theme = getExportCellTheme({
                              shiftCode: cell?.shift_code,
                              branchCode: cell?.branch_code,
                              homeBranchCode,
                              zebraBg,
                            });

                            return (
                              <td
                                key={date}
                                style={{
                                  padding: showDetails ? "5px 4px" : "6px 4px",
                                  textAlign: "center",
                                  verticalAlign: "middle",
                                  backgroundColor: theme.bg,
                                  borderRight:
                                    showDetails || colIdx < weekDates.length - 1
                                      ? "1px solid #CBD5E1"
                                      : "none",
                                }}
                              >
                                <div
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "4px",
                                    fontFamily:
                                      "var(--font-jetbrains-mono), monospace",
                                    fontSize: showDetails ? "12.5px" : "13px",
                                    fontWeight: theme.fontWeight,
                                    color: theme.text,
                                    lineHeight: 1.2,
                                    letterSpacing: "0.01em",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  <span>{theme.label}</span>
                                  {theme.branchTag && (
                                    <span
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        borderRadius: "4px",
                                        border: "1px solid #FDBA74",
                                        backgroundColor: "#FFFFFF",
                                        padding: "1px 4px",
                                        fontSize: "9.5px",
                                        fontWeight: 800,
                                        color: "#9A3412",
                                        lineHeight: 1,
                                      }}
                                    >
                                      {theme.branchTag}
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          {showDetails && (
                            <td
                              style={{
                                padding: "5px 6px",
                                textAlign: "center",
                                backgroundColor: zebraBg,
                                fontFamily:
                                  "var(--font-jetbrains-mono), monospace",
                                fontSize: "11px",
                                fontVariantNumeric: "tabular-nums",
                                color: "#0F172A",
                              }}
                            >
                              <strong>{masukCount}M</strong>
                              <span
                                style={{ color: "#94A3B8", margin: "0 3px" }}
                              >
                                ·
                              </span>
                              <span
                                style={{
                                  color: offCount > 0 ? "#B91C1C" : "#94A3B8",
                                  fontWeight: offCount > 0 ? 700 : 400,
                                }}
                              >
                                {offCount} OFF
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {isCafeDivision && renderBakingRow()}
                  </tbody>
                </table>
              </div>
            );
          })}

          {/* Fallback jika divisi CAFE tidak ada */}
          {!hasCafeDivision && (
            <div
              style={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #CBD5E1",
                borderRadius: "10px",
                overflow: "hidden",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  tableLayout: "fixed",
                }}
              >
                {renderColumnHeaders()}
                <tbody>{renderBakingRow()}</tbody>
              </table>
            </div>
          )}

          {/* Kartu Rekap Harian Tim (Hanya Detail Mode) */}
          {showDetails && (
            <div
              style={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #CBD5E1",
                borderRadius: "10px",
                overflow: "hidden",
                boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  tableLayout: "fixed",
                }}
              >
                <tbody>
                  <tr
                    style={{
                      backgroundColor: "#F1F5F9",
                      borderBottom: "1px solid #CBD5E1",
                    }}
                  >
                    <th
                      style={{
                        width: firstColWidth,
                        padding: "7px 12px",
                        textAlign: "left",
                        borderRight: "1px solid #CBD5E1",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        color: "#0F172A",
                      }}
                    >
                      TOTAL MASUK
                    </th>
                    {dailyHeadcounts.map((day) => (
                      <td
                        key={day.date}
                        style={{
                          padding: "7px 6px",
                          textAlign: "center",
                          borderRight: "1px solid #CBD5E1",
                          fontFamily: "var(--font-jetbrains-mono), monospace",
                          fontSize: "12.5px",
                          fontWeight: 700,
                          color: "#0F172A",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {day.totalMasuk}
                      </td>
                    ))}
                    <td
                      style={{
                        width: rekapColWidth,
                        padding: "7px 6px",
                        textAlign: "center",
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        color: "#334155",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {dailyHeadcounts.reduce((acc, d) => acc + d.totalMasuk, 0)}
                    </td>
                  </tr>

                  <tr
                    style={{
                      backgroundColor: "#FFF1F2",
                      borderBottom: "1px solid #CBD5E1",
                    }}
                  >
                    <th
                      style={{
                        padding: "7px 12px",
                        textAlign: "left",
                        borderRight: "1px solid #CBD5E1",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        color: "#B91C1C",
                      }}
                    >
                      TOTAL OFF
                    </th>
                    {dailyHeadcounts.map((day) => (
                      <td
                        key={day.date}
                        style={{
                          padding: "7px 6px",
                          textAlign: "center",
                          borderRight: "1px solid #CBD5E1",
                          fontFamily: "var(--font-jetbrains-mono), monospace",
                          fontSize: "12.5px",
                          fontWeight: 700,
                          color: "#B91C1C",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {day.totalOff}
                      </td>
                    ))}
                    <td
                      style={{
                        padding: "7px 6px",
                        textAlign: "center",
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        color: "#B91C1C",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {dailyHeadcounts.reduce((acc, d) => acc + d.totalOff, 0)}
                    </td>
                  </tr>

                  <tr
                    style={{
                      backgroundColor: "#FFFFFF",
                      borderBottom: "1px solid #CBD5E1",
                    }}
                  >
                    <th
                      style={{
                        padding: "6px 12px",
                        textAlign: "left",
                        borderRight: "1px solid #CBD5E1",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#475569",
                      }}
                    >
                      FISIK {homeBranchCode}
                    </th>
                    {dailyHeadcounts.map((day) => (
                      <td
                        key={day.date}
                        style={{
                          padding: "6px 6px",
                          textAlign: "center",
                          borderRight: "1px solid #CBD5E1",
                          fontFamily: "var(--font-jetbrains-mono), monospace",
                          fontSize: "12px",
                          fontWeight: 700,
                          color: "#15803D",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {day.physicalHomeCount}
                      </td>
                    ))}
                    <td
                      style={{
                        padding: "6px 6px",
                        textAlign: "center",
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#475569",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {dailyHeadcounts.reduce(
                        (acc, d) => acc + d.physicalHomeCount,
                        0
                      )}
                    </td>
                  </tr>

                  <tr style={{ backgroundColor: "#F8FAFC" }}>
                    <th
                      style={{
                        padding: "6px 12px",
                        textAlign: "left",
                        borderRight: "1px solid #CBD5E1",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#475569",
                      }}
                    >
                      LUAR CABANG
                    </th>
                    {dailyHeadcounts.map((day) => (
                      <td
                        key={day.date}
                        style={{
                          padding: "6px 6px",
                          textAlign: "center",
                          borderRight: "1px solid #CBD5E1",
                          fontFamily: "var(--font-jetbrains-mono), monospace",
                          fontSize: "12px",
                          fontWeight: 700,
                          color: day.bkoCount > 0 ? "#9A3412" : "#94A3B8",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {day.bkoCount}
                      </td>
                    ))}
                    <td
                      style={{
                        padding: "6px 6px",
                        textAlign: "center",
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#475569",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {dailyHeadcounts.reduce((acc, d) => acc + d.bkoCount, 0)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Keterangan Kode & Warna (Legend Detail Mode — Sinkron dengan Warna Sel Pastel) */}
        {showDetails && (
          <div
            style={{
              marginTop: "12px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px 14px",
              border: "1px solid #CBD5E1",
              borderRadius: "10px",
              backgroundColor: "#FFFFFF",
              padding: "9px 14px",
            }}
          >
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "#475569",
              }}
            >
              Keterangan Kode:
            </span>

            {SHIFT_LEGEND_ITEMS.map((item) => {
              const swatch = getExportCellTheme({
                shiftCode: item.code,
                homeBranchCode,
                zebraBg: "#F8FAFC",
              });

              return (
                <div
                  key={item.code}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "28px",
                      height: "20px",
                      padding: "0 6px",
                      borderRadius: "5px",
                      border: "1px solid #CBD5E1",
                      backgroundColor: swatch.bg,
                      color: swatch.text,
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      fontSize: "10.5px",
                      fontWeight: 700,
                      lineHeight: 1,
                    }}
                  >
                    {item.code}
                  </span>
                  <span
                    style={{
                      fontSize: "11.5px",
                      fontWeight: 500,
                      color: "#475569",
                    }}
                  >
                    = {item.label}
                  </span>
                </div>
              );
            })}

            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  height: "20px",
                  padding: "0 6px",
                  borderRadius: "5px",
                  border: "1px solid #FDBA74",
                  backgroundColor: "#E0E7FF",
                  color: "#3730A3",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                  fontSize: "10.5px",
                  fontWeight: 700,
                  lineHeight: 1,
                }}
              >
                <span>S</span>
                <span
                  style={{
                    borderRadius: "3px",
                    border: "1px solid #FDBA74",
                    backgroundColor: "#FFFFFF",
                    padding: "1px 3px",
                    fontSize: "8.5px",
                    fontWeight: 800,
                    color: "#9A3412",
                  }}
                >
                  RYL
                </span>
              </span>
              <span
                style={{
                  fontSize: "11.5px",
                  fontWeight: 500,
                  color: "#475569",
                }}
              >
                = Luar Cabang ({homeBranchCode})
              </span>
            </div>
          </div>
        )}

        {/* Footer Catatan & Tanda Tangan / Persetujuan (Detail Mode) */}
        {showDetails && (
          <div
            style={{
              marginTop: "14px",
              display: "flex",
              alignItems: "stretch",
              justifyContent: "space-between",
              gap: "16px",
            }}
          >
            <div
              style={{
                flex: 1,
                border: "1px solid #CBD5E1",
                borderRadius: "10px",
                backgroundColor: "#FFFFFF",
                padding: "10px 14px",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#475569",
                  marginBottom: "4px",
                }}
              >
                Catatan Jadwal
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "#334155",
                  lineHeight: 1.45,
                }}
              >
                {schedule.notes?.trim()
                  ? schedule.notes.trim()
                  : "Harap memperhatikan jam masuk shift masing-masing dan konfirmasi ke SPV apabila ada kebutuhan penyesuaian operasional."}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: "14px",
              }}
            >
              <div
                style={{
                  width: "210px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "10px",
                  backgroundColor: "#FFFFFF",
                  padding: "10px 14px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: "82px",
                }}
              >
                <div style={{ fontSize: "11px", color: "#64748B" }}>
                  Disusun oleh:
                </div>
                <div
                  style={{
                    borderTop: "1px solid #CBD5E1",
                    paddingTop: "6px",
                    marginTop: "28px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#0F172A",
                  }}
                >
                  SPV TSM Rungkut
                </div>
              </div>

              <div
                style={{
                  width: "210px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "10px",
                  backgroundColor: "#FFFFFF",
                  padding: "10px 14px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: "82px",
                }}
              >
                <div style={{ fontSize: "11px", color: "#64748B" }}>
                  Disetujui oleh:
                </div>
                <div
                  style={{
                    borderTop: "1px solid #CBD5E1",
                    paddingTop: "6px",
                    marginTop: "28px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#0F172A",
                  }}
                >
                  Area Manager
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
