/**
 * Shared CSV file helpers: UTF-8 BOM (so Excel reads accents correctly),
 * spreadsheet formula-injection guard and a source/as-of footer row.
 * Saving the file is done by utils/fileDownload.ts.
 */

/** Neutralise values a spreadsheet would execute (= + - @ tab CR) with a leading apostrophe. */
export function guardFormula(text: string): string {
  // A plain negative number such as "-0.3" is data, not a formula: leave it.
  if (/^-\d+(\.\d+)?$/.test(text)) return text;
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = guardFormula(String(value));
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvFooterRow(source: string, asOf: string, url: string): string {
  return csvCell(`Source: ${source}. As of: ${asOf}. Exported from ${url}`);
}

export const CSV_BOM = "﻿";

export function withBom(csv: string): string {
  return csv.startsWith(CSV_BOM) ? csv : CSV_BOM + csv;
}
