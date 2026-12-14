import { forwardRef, Fragment } from "react";
import {
  formatIndonesianDateRange,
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
import { ShiftBadge, ShiftLegend } from "@/components/schedule/ShiftBadge";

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

function formatShortDate(dateStr: string): string {
  const date = parseISODateUTC(dateStr);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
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
        bg: "#D1FAE5",
        text: "#065F46",
        border: "#A7F3D0",
      };
    case "REVIEW_AM":
      return {
        label: "REVIEW AM",
        bg: "#FEF9C3",
        text: "#854D0E",
        border: "#FDE68A",
      };
    default:
      return {
        label: "DRAFT",
        bg: "#F1F5F9",
        text: "#475569",
        border: "#CBD5E1",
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

    return (
      <div
        ref={ref}
        style={{
          width: "1200px",
          minWidth: "1200px",
          maxWidth: "1200px",
          backgroundColor: "#FFFFFF",
          color: "#0F172A",
          padding: "24px 28px",
          boxSizing: "border-box",
          fontFamily: "var(--font-poppins), ui-sans-serif, system-ui, sans-serif",
        }}
      >
        {/* Header Resmi */}
        <div
          style={{
            display: "flex",
            alignItems: showDetails ? "flex-start" : "center",
            justifyContent: "space-between",
            borderBottom: "2px solid #D0D4E4",
            paddingBottom: showDetails ? "14px" : "10px",
            marginBottom: showDetails ? "16px" : "12px",
          }}
        >
          <div>
            {showDetails && (
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  color: "#475569",
                  textTransform: "uppercase",
                }}
              >
                DOKUMEN OPERASIONAL MINGGUAN · KODE CABANG {homeBranchCode}
              </div>
            )}
            <h1
              style={{
                fontSize: showDetails ? "20px" : "18px",
                fontWeight: 700,
                color: "#0F172A",
                margin: showDetails ? "4px 0 0 0" : 0,
                letterSpacing: "-0.02em",
              }}
            >
              JADWAL KERJA KRU — XXI TRANSMART RUNGKUT
            </h1>
            <div
              style={{
                marginTop: "4px",
                fontSize: "13px",
                color: "#475569",
                display: "flex",
                alignItems: "center",
                gap: "10px",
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
                      fontSize: "12px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {schedule.start_date} s/d {schedule.end_date}
                  </span>
                </>
              )}
            </div>
          </div>

          {showDetails && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: "6px",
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
                  fontSize: "12px",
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
          )}
        </div>

        {/* Matriks Jadwal Utuh (Tanpa Scrollbar) */}
        <div
          style={{
            border: "1px solid #D0D4E4",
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
            <thead>
              <tr
                style={{
                  backgroundColor: "#F1F5F9",
                  borderBottom: "1px solid #D0D4E4",
                }}
              >
                <th
                  style={{
                    width: showDetails ? "210px" : "220px",
                    padding: "9px 12px",
                    textAlign: "left",
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "#475569",
                    borderRight: "1px solid #D0D4E4",
                  }}
                >
                  {showDetails ? "Karyawan / Jobdesk" : "Karyawan"}
                </th>
                {weekDates.map((date, idx) => (
                  <th
                    key={date}
                    style={{
                      padding: "8px 6px",
                      textAlign: "center",
                      borderRight:
                        showDetails || idx < weekDates.length - 1
                          ? "1px solid #D0D4E4"
                          : "none",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#0F172A",
                      }}
                    >
                      {getIndonesianDayName(date)}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#475569",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {formatShortDate(date)}
                    </div>
                  </th>
                ))}
                {showDetails && (
                  <th
                    style={{
                      width: "96px",
                      padding: "8px 6px",
                      textAlign: "center",
                      fontSize: "11px",
                      fontWeight: 700,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: "#475569",
                    }}
                  >
                    Rekap
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {(() => {
                const hasCafeDivision = groupedDivisions.some(
                  ({ division }) => division.name.trim().toUpperCase() === "CAFE"
                );

                const bakingRow = (
                  <tr
                    style={{
                      backgroundColor: "#FFFBEB",
                      borderBottom: "1px solid #D0D4E4",
                    }}
                  >
                    <th
                      style={{
                        padding: "7px 12px",
                        textAlign: "left",
                        borderRight: "1px solid #D0D4E4",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        color: "#92400E",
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
                            padding: "6px 4px",
                            textAlign: "center",
                            borderRight:
                              showDetails || idx < weekDates.length - 1
                                ? "1px solid #E2E8F0"
                                : "none",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            color: emp ? "#0F172A" : "#94A3B8",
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
                          fontWeight: 600,
                        }}
                      >
                        PIC Harian
                      </td>
                    )}
                  </tr>
                );

                return (
                  <>
                    {groupedDivisions.map(({ division, members }) => (
                <Fragment key={division.id}>
                  <tr
                    style={{
                      backgroundColor: "#E2E8F0",
                      borderBottom: "1px solid #CBD5E1",
                    }}
                  >
                    <th
                      colSpan={
                        showDetails
                          ? weekDates.length + 2
                          : weekDates.length + 1
                      }
                      style={{
                        padding: "5px 12px",
                        textAlign: "left",
                        fontSize: "11px",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "#0F172A",
                      }}
                    >
                      {showDetails
                        ? `${division.name} (${members.length} personel)`
                        : division.name}
                    </th>
                  </tr>

                  {members.map((employee) => {
                    let masukCount = 0;
                    let offCount = 0;

                    for (const date of weekDates) {
                      const cell = entries[entryMapKey(employee.id, date)];
                      const code = cell?.shift_code.trim().toUpperCase() ?? "";
                      if (!code || code === "X") continue;
                      if (code === "OFF") offCount += 1;
                      else masukCount += 1;
                    }

                    return (
                      <tr
                        key={employee.id}
                        style={{
                          borderBottom: "1px solid #E2E8F0",
                          backgroundColor: "#FFFFFF",
                        }}
                      >
                        <th
                          style={{
                            padding: "6px 12px",
                            textAlign: "left",
                            borderRight: "1px solid #D0D4E4",
                            fontWeight: 400,
                          }}
                        >
                          <div
                            style={{
                              fontSize: "12.5px",
                              fontWeight: 600,
                              color: "#0F172A",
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
                              }}
                            >
                              {employee.jobdesk}
                            </div>
                          )}
                        </th>

                        {weekDates.map((date, idx) => {
                          const cell = entries[entryMapKey(employee.id, date)];
                          return (
                            <td
                              key={date}
                              style={{
                                padding: "5px 4px",
                                textAlign: "center",
                                borderRight:
                                  showDetails || idx < weekDates.length - 1
                                    ? "1px solid #E2E8F0"
                                    : "none",
                                verticalAlign: "middle",
                              }}
                            >
                              {cell?.shift_code ? (
                                <ShiftBadge
                                  shiftCode={cell.shift_code}
                                  branchCode={cell.branch_code}
                                  homeBranchCode={homeBranchCode}
                                  isAutoFilled={false}
                                />
                              ) : (
                                <span
                                  style={{
                                    color: "#CBD5E1",
                                    fontSize: "11px",
                                  }}
                                >
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}

                        {showDetails && (
                          <td
                            style={{
                              padding: "5px 6px",
                              textAlign: "center",
                              fontFamily:
                                "var(--font-jetbrains-mono), monospace",
                              fontSize: "11px",
                              fontVariantNumeric: "tabular-nums",
                              color: "#0F172A",
                            }}
                          >
                            <strong>{masukCount}M</strong>
                            <span style={{ color: "#94A3B8", margin: "0 3px" }}>
                              ·
                            </span>
                            <span
                              style={{
                                color: offCount > 0 ? "#991B1B" : "#94A3B8",
                                fontWeight: offCount > 0 ? 600 : 400,
                              }}
                            >
                              {offCount} OFF
                            </span>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {division.name.trim().toUpperCase() === "CAFE" && bakingRow}
                </Fragment>
              ))}

                    {!hasCafeDivision && bakingRow}
                  </>
                );
              })()}
            </tbody>

            {/* Rekap Harian */}
            {showDetails && (
              <tfoot>
              <tr
                style={{
                  backgroundColor: "#F1F5F9",
                  borderBottom: "1px solid #E2E8F0",
                }}
              >
                <th
                  style={{
                    padding: "6px 12px",
                    textAlign: "left",
                    borderRight: "1px solid #D0D4E4",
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
                      padding: "6px",
                      textAlign: "center",
                      borderRight: "1px solid #E2E8F0",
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
                    padding: "6px",
                    textAlign: "center",
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    color: "#475569",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {dailyHeadcounts.reduce((acc, d) => acc + d.totalMasuk, 0)}
                </td>
              </tr>

              <tr
                style={{
                  backgroundColor: "#F1F5F9",
                  borderBottom: "1px solid #E2E8F0",
                }}
              >
                <th
                  style={{
                    padding: "6px 12px",
                    textAlign: "left",
                    borderRight: "1px solid #D0D4E4",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    color: "#991B1B",
                  }}
                >
                  TOTAL OFF
                </th>
                {dailyHeadcounts.map((day) => (
                  <td
                    key={day.date}
                    style={{
                      padding: "6px",
                      textAlign: "center",
                      borderRight: "1px solid #E2E8F0",
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      fontSize: "12.5px",
                      fontWeight: 700,
                      color: "#991B1B",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {day.totalOff}
                  </td>
                ))}
                <td
                  style={{
                    padding: "6px",
                    textAlign: "center",
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    color: "#991B1B",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {dailyHeadcounts.reduce((acc, d) => acc + d.totalOff, 0)}
                </td>
              </tr>

              <tr
                style={{
                  backgroundColor: "#F8FAFC",
                  borderBottom: "1px solid #E2E8F0",
                }}
              >
                <th
                  style={{
                    padding: "5px 12px",
                    textAlign: "left",
                    borderRight: "1px solid #D0D4E4",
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
                      padding: "5px",
                      textAlign: "center",
                      borderRight: "1px solid #E2E8F0",
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#065F46",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {day.physicalHomeCount}
                  </td>
                ))}
                <td
                  style={{
                    padding: "5px",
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
                    padding: "5px 12px",
                    textAlign: "left",
                    borderRight: "1px solid #D0D4E4",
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
                      padding: "5px",
                      textAlign: "center",
                      borderRight: "1px solid #E2E8F0",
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
                    padding: "5px",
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
            </tfoot>
            )}
          </table>
        </div>

        {/* Keterangan Kode & Warna (Legend) */}
        {showDetails && (
          <div style={{ marginTop: "12px" }}>
            <ShiftLegend compact homeBranchCode={homeBranchCode} />
          </div>
        )}

        {/* Footer Catatan & Tanda Tangan / Persetujuan */}
        {showDetails && (
          <div
          style={{
            marginTop: "16px",
            display: "flex",
            alignItems: "stretch",
            justifyContent: "space-between",
            gap: "20px",
          }}
        >
          <div
            style={{
              flex: 1,
              border: "1px solid #E2E8F0",
              borderRadius: "8px",
              backgroundColor: "#F8FAFC",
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
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "210px",
                border: "1px solid #D0D4E4",
                borderRadius: "8px",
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
                border: "1px solid #D0D4E4",
                borderRadius: "8px",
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
