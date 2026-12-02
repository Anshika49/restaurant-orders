const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/;

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

const istDateOnlyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Escapes a single CSV cell and protects against spreadsheet formula injection
 * for values beginning with =, +, -, @, tab, or carriage return.
 */
export function escapeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return "";
  }

  let str = String(value);

  if (FORMULA_PREFIX_PATTERN.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Builds an RFC 4180 CSV string from header names and row arrays.
 */
export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[]
): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\r\n");
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIstDateString(): string {
  return istDateOnlyFormatter.format(new Date());
}

/**
 * Converts a YYYY-MM-DD date range in Asia/Kolkata (UTC+05:30, no DST)
 * into UTC start/end Date bounds for database filtering.
 */
export function istDateRangeToUtc(
  dateFrom: string,
  dateTo?: string
): { startUtc: Date; endUtc: Date } | null {
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDatePattern.test(dateFrom)) {
    return null;
  }
  const endStr = dateTo ?? dateFrom;
  if (!isoDatePattern.test(endStr)) {
    return null;
  }

  const startUtc = new Date(`${dateFrom}T00:00:00.000+05:30`);
  const endUtc = new Date(`${endStr}T23:59:59.999+05:30`);

  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    return null;
  }

  return { startUtc, endUtc };
}

/**
 * Formats a Date or ISO string in Asia/Kolkata for CSV output.
 */
export function formatIstTimestampForCsv(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return `${istDateTimeFormatter.format(date)} IST`;
}

/**
 * Formats integer paise as a plain decimal INR string (e.g. "249.50") for CSV numeric cells.
 */
export function formatPaiseForCsv(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rem = Math.abs(paise % 100);
  return `${rupees}.${String(rem).padStart(2, "0")}`;
}
