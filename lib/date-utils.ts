const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const INDONESIAN_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

/**
 * Parses a 'YYYY-MM-DD' string into a UTC Date at midnight.
 * Throws if the string is not a valid calendar date.
 */
export function parseISODateUTC(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Format tanggal tidak valid: "${dateStr}". Gunakan YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Tanggal kalender tidak valid: "${dateStr}".`);
  }

  return date;
}

/**
 * Formats a UTC Date as 'YYYY-MM-DD'.
 */
export function formatISODateUTC(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Adds a number of days to a 'YYYY-MM-DD' string in UTC.
 */
export function addDaysISO(dateStr: string, days: number): string {
  const date = parseISODateUTC(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return formatISODateUTC(date);
}

/**
 * Returns ISO day of week: 1 = Senin ... 7 = Minggu.
 */
export function getISODayOfWeek(dateStr: string): number {
  const day = parseISODateUTC(dateStr).getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * Returns true if the 'YYYY-MM-DD' date falls on a Monday.
 */
export function isMondayISO(dateStr: string): boolean {
  return getISODayOfWeek(dateStr) === 1;
}

/**
 * Generates an array of 7 consecutive 'YYYY-MM-DD' strings starting from startDate.
 */
export function getWeekDatesISO(startDate: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDaysISO(startDate, index));
}

/**
 * Returns the Indonesian weekday name for a 'YYYY-MM-DD' date.
 */
export function getIndonesianDayName(dateStr: string): string {
  const utcDay = parseISODateUTC(dateStr).getUTCDay();
  return INDONESIAN_DAYS[utcDay];
}

/**
 * Formats a single 'YYYY-MM-DD' date into Indonesian format, e.g. "7 Desember 2026".
 */
export function formatIndonesianDate(dateStr: string): string {
  const date = parseISODateUTC(dateStr);
  const day = date.getUTCDate();
  const month = INDONESIAN_MONTHS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Formats a schedule date range into concise Indonesian format:
 * - Same month & year: "7 – 13 Desember 2026"
 * - Different month, same year: "28 November – 4 Desember 2026"
 * - Different year: "28 Desember 2026 – 3 Januari 2027"
 */
export function formatIndonesianDateRange(
  startDateStr: string,
  endDateStr: string
): string {
  const start = parseISODateUTC(startDateStr);
  const end = parseISODateUTC(endDateStr);

  const startDay = start.getUTCDate();
  const startMonth = INDONESIAN_MONTHS[start.getUTCMonth()];
  const startYear = start.getUTCFullYear();

  const endDay = end.getUTCDate();
  const endMonth = INDONESIAN_MONTHS[end.getUTCMonth()];
  const endYear = end.getUTCFullYear();

  if (startYear === endYear && startMonth === endMonth) {
    return `${startDay} – ${endDay} ${endMonth} ${endYear}`;
  }

  if (startYear === endYear) {
    return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
  }

  return `${startDay} ${startMonth} ${startYear} – ${endDay} ${endMonth} ${endYear}`;
}

/**
 * Checks whether a string is a valid 'YYYY-MM' calendar month.
 */
export function isValidMonthYYYYMM(monthStr: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr.trim());
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/**
 * Returns the first and last 'YYYY-MM-DD' dates for a given 'YYYY-MM' month.
 */
export function getMonthDateRange(monthStr: string): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  if (!isValidMonthYYYYMM(monthStr)) {
    throw new Error(`Format bulan tidak valid: "${monthStr}". Gunakan YYYY-MM.`);
  }
  const [yearStr, monthPart] = monthStr.trim().split("-");
  const year = Number(yearStr);
  const month = Number(monthPart);
  const lastDayDate = new Date(Date.UTC(year, month, 0));
  const daysInMonth = lastDayDate.getUTCDate();

  return {
    startDate: `${yearStr}-${monthPart}-01`,
    endDate: `${yearStr}-${monthPart}-${String(daysInMonth).padStart(2, "0")}`,
    daysInMonth,
  };
}

/**
 * Generates all calendar dates ('YYYY-MM-DD') in a given 'YYYY-MM' month.
 */
export function getMonthCalendarDates(monthStr: string): string[] {
  const { startDate, daysInMonth } = getMonthDateRange(monthStr);
  return Array.from({ length: daysInMonth }, (_, i) =>
    addDaysISO(startDate, i)
  );
}

/**
 * Formats 'YYYY-MM' into Indonesian month & year, e.g. "Desember 2026".
 */
export function formatIndonesianMonthLabel(monthStr: string): string {
  if (!isValidMonthYYYYMM(monthStr)) {
    return monthStr;
  }
  const [yearStr, monthPart] = monthStr.trim().split("-");
  const monthIndex = Number(monthPart) - 1;
  return `${INDONESIAN_MONTHS[monthIndex]} ${yearStr}`;
}

const INDONESIAN_SHORT_MONTHS = [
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

/**
 * Formats a single 'YYYY-MM-DD' date with abbreviated month, e.g. "14 Des 2026".
 */
export function formatIndonesianShortDate(dateStr: string): string {
  const date = parseISODateUTC(dateStr);
  const day = date.getUTCDate();
  const month = INDONESIAN_SHORT_MONTHS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Returns the current 'YYYY-MM' in Asia/Jakarta (WIB) timezone.
 * Call only on the client or after a dynamic boundary (`await io()` / `await cookies()`) on the server.
 */
export function getCurrentMonthWIB(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/**
 * Returns the current calendar date ('YYYY-MM-DD') in Asia/Jakarta (WIB) timezone.
 * Call only on the client or after a dynamic boundary (`await io()` / `await cookies()`) on the server.
 */
export function getTodayWIBISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}
