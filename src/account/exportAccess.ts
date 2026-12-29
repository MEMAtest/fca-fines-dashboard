/** The one way to get permission to export. Call it before loading anything heavy. */
import { recordExport, type ExportRequest, type RecordOutcome } from "./accountApi.js";
import { mintExportGrant, type ExportGrant } from "./exportGrant.js";

export type { ExportRequest } from "./accountApi.js";
export type { ExportGrant } from "./exportGrant.js";

/** The sign-up dialog. Resolves true once the export has been recorded, false if closed. */
export type ExportDialogHost = (request: ExportRequest, reason: Exclude<RecordOutcome, "recorded">) => Promise<boolean>;

let host: ExportDialogHost | null = null;

export function registerExportDialog(next: ExportDialogHost) {
  host = next;
  return () => {
    if (host === next) host = null;
  };
}

/** Signs the reader in to keep something in their account. Resolves true once they are. */
export async function requireSignIn(keep: "checklist" | "rating" = "checklist"): Promise<boolean> {
  const request: ExportRequest = { what: keep === "rating" ? "country rating" : "country checklist", format: "account", rows: 1, keep };
  const outcome = await recordExport(request);
  return outcome === "recorded" || Boolean(host && await host(request, outcome));
}

/** Resolves a grant for one file, or null when the export must not happen. */
export async function requireExportAccess(request: ExportRequest): Promise<ExportGrant | null> {
  const outcome = await recordExport(request);
  const allowed = outcome === "recorded" || Boolean(host && await host(request, outcome));
  return allowed ? mintExportGrant(request.what, request.format) : null;
}
