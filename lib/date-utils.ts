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
