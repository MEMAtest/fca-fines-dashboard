import type { FineRecord } from "../types.js";
import { getBestRecordSourceUrl } from "./sourceLinks.js";
import { trackEvent } from "./analytics.js";
import { trackDownload } from "./siteActions.js";
import { csvFooterRow } from "./csvFile.js";
import { saveCsvFile, saveFile } from "./fileDownload.js";
import { spendExportGrant, type ExportGrant } from "../account/exportGrant.js";

export interface ExportOptions {
  /** From requireExportAccess: nothing is exported without it. */
  grant: ExportGrant;
  filename: string;
  format: "csv" | "xlsx" | "json" | "pdf" | "png";
  records: FineRecord[];
  elementId?: string;
  transform?: (record: FineRecord) => Record<string, string | number>;
}

function formatRecords(
  records: FineRecord[],
  transform?: ExportOptions["transform"],
) {
  if (transform) {
    return records.map((record) => transform(record));
  }
  const generatedAt = new Date().toISOString();
  const scope = typeof window === "undefined" ? "RegActions workspace" : `${window.location.pathname}${window.location.search}`;
  return records.map((record) => ({
    "Canonical Case ID": record.canonical_case_id || record.fine_reference || record.id || "—",
    Reference: record.fine_reference || "—",
    "Date Issued": new Date(record.date_issued).toLocaleDateString("en-GB"),
    Year: record.year_issued,
    Month: record.month_issued,
    "Firm/Individual": record.firm_individual,
    "Firm Category": record.firm_category || "—",
    "Breach Type": record.breach_type || "—",
    "Breach Categories": record.breach_categories?.join("; ") || "—",
    "Amount (£)": record.requires_amount_review ? "Under review" : record.amount,
    "Amount Quality": record.amount_quality || "reported",
    "Amount Review Required": record.requires_amount_review ? "Yes" : "No",
    Summary: record.summary,
    "Control evidence basis": record.control_matches?.map((match) => `${match.label} (${match.basis})`).join("; ") || "—",
    "Control evidence excerpts": record.control_matches?.map((match) => `${match.label}: ${match.passage}`).join(" | ") || "—",
    "Control evidence sources": record.control_matches?.map((match) => match.sourceUrl).filter(Boolean).join("; ") || "—",
    "Control evidence source hashes": record.control_matches?.map((match) => match.contentHash).filter(Boolean).join("; ") || "—",
    "Control evidence source locators": record.control_matches?.map((match) => match.locator).filter(Boolean).join("; ") || "—",
    "Control evidence source dates": record.control_matches?.map((match) => match.date).filter(Boolean).join("; ") || "—",
    "Control evidence respondents": record.control_matches?.map((match) => match.respondent).filter(Boolean).join("; ") || "—",
    "Control evidence attribution methods": record.control_matches?.map((match) => match.attributionMethod).filter(Boolean).join("; ") || "—",
    Regulator: record.regulator,
    "Official Source URL": getBestRecordSourceUrl(record) || "—",
    "Exported At": generatedAt,
    "Workspace Scope": scope,
    "Methodology Version": "enforcement-evidence-v1",
  }));
}

export async function exportData({
  grant,
  filename,
  format,
  records,
  elementId,
  transform,
}: ExportOptions) {
  if (!records.length) {
    throw new Error("No data to export");
  }
  const formatted = formatRecords(records, transform);

  switch (format) {
    case "csv": {
      const { default: Papa } = await import("papaparse");
      // escapeFormulae prefixes cells starting = + - @ with a quote (CSV injection guard).
      const body = Papa.unparse(formatted, { escapeFormulae: true });
      const latest = records.map((record) => record.date_issued).sort().slice(-1)[0];
      const asOf = latest ? String(latest).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const footer = csvFooterRow(
        "RegActions enforcement evidence (official regulator sources; see Official Source URL column)",
        asOf,
        typeof window === "undefined" ? "https://regactions.com" : `https://regactions.com${window.location.pathname}`,
      );
      saveCsvFile(grant, `${body}\r\n${footer}`, `${filename}.csv`);
      break;
    }
    case "json": {
      saveFile(grant, new Blob([JSON.stringify(formatted, null, 2)], { type: "application/json" }), `${filename}.json`);
      break;
    }
    case "xlsx": {
      const XLSX = await import("xlsx");
      const worksheet = XLSX.utils.json_to_sheet(formatted);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Fines");

      // Add summary sheet
      const totalAmount = records.reduce((sum, r) => sum + r.amount, 0);
      const summary = [
        { Metric: "Total Records", Value: records.length },
        {
          Metric: "Total Amount",
          Value: `£${totalAmount.toLocaleString("en-GB")}`,
        },
        {
          Metric: "Average Fine",
          Value: `£${Math.round(totalAmount / records.length).toLocaleString("en-GB")}`,
        },
        {
          Metric: "Largest Fine",
          Value: `£${Math.max(...records.map((r) => r.amount)).toLocaleString("en-GB")}`,
        },
        {
          Metric: "Smallest Fine",
          Value: `£${Math.min(...records.map((r) => r.amount)).toLocaleString("en-GB")}`,
        },
        {
          Metric: "Date Range",
          Value: `${Math.min(...records.map((r) => r.year_issued))} - ${Math.max(...records.map((r) => r.year_issued))}`,
        },
        { Metric: "Export Date", Value: new Date().toLocaleString("en-GB") },
        { Metric: "Data as of", Value: records.map((record) => record.date_issued).sort().slice(-1)[0] || "Not recorded" },
        { Metric: "Counting unit", Value: "Canonical public enforcement case" },
        { Metric: "Methodology", Value: "enforcement-evidence-v1" },
        { Metric: "Scope", Value: typeof window === "undefined" ? "RegActions workspace" : `${window.location.pathname}${window.location.search}` },
      ];
      const summarySheet = XLSX.utils.json_to_sheet(summary);
      XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

      const bytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      saveFile(grant, new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
      break;
    }
    case "pdf": {
      // Made through the print window rather than as a download, so it is checked and counted here.
      spendExportGrant(grant);
      const { exportPdfDocument } = await import("./exportPdf.js");
      await exportPdfDocument(filename, formatted, records);
      trackDownload("fines records", format);
      break;
    }
    case "png": {
      if (!elementId) throw new Error("elementId is required for PNG export");
      const element = document.getElementById(elementId);
      if (!element) throw new Error("Unable to find element to export");
      const html2canvas = (await import("html2canvas")).default as unknown as (
        target: HTMLElement,
      ) => Promise<HTMLCanvasElement>;
      const canvas = await html2canvas(element);
      saveFile(grant, canvas.toDataURL("image/png"), `${filename}.png`);
      break;
    }
    default:
      throw new Error(`Unsupported format: ${format}`);
  }

  const path = typeof window === "undefined" ? "server" : window.location.pathname;
  const surface = path.startsWith("/regulators/")
    ? "regulator_workspace"
    : path.startsWith("/fines")
      ? "fines_workspace"
      : path.startsWith("/enforcement")
        ? "enforcement_workspace"
        : "other_workspace";
  trackEvent("evidence_export_completed", { format, surface });
}
