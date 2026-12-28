/**
 * The only place on the site that creates a download. Each file needs a grant
 * from account/exportAccess.ts, and is counted here.
 */
import { spendExportGrant, type ExportGrant } from "../account/exportGrant.js";
import { withBom } from "./csvFile.js";
import { trackDownload } from "./siteActions.js";

/** `content` is a Blob, or a data: URL already holding the file. */
export function saveFile(grant: ExportGrant, content: Blob | string, filename: string) {
  spendExportGrant(grant);
  const url = typeof content === "string" ? content : URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers read the file after the click returns.
  if (typeof content !== "string") window.setTimeout(() => URL.revokeObjectURL?.(url), 60_000);
  trackDownload(grant.what, grant.format);
}

/** "Print / save PDF". The browser's own print menu is not affected; prints are counted on beforeprint. */
export function printPage(grant: ExportGrant) {
  spendExportGrant(grant);
  window.print();
}

export function saveCsvFile(grant: ExportGrant, csv: string, filename: string) {
  saveFile(grant, new Blob([withBom(csv)], { type: "text/csv;charset=utf-8" }), filename);
}
