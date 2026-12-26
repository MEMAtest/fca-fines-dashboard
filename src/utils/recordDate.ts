const formatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The date of a case. Records whose source gives no date are stored as
 * 1 January 1900, which must never be shown as if it were real.
 */
export function formatRecordDate(value: string | null | undefined) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() <= 1900 ? "Date not given" : formatter.format(date);
}
