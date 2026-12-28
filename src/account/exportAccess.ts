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

/** Resolves a grant for one file, or null when the export must not happen. */
export async function requireExportAccess(request: ExportRequest): Promise<ExportGrant | null> {
  const outcome = await recordExport(request);
  const allowed = outcome === "recorded" || Boolean(host && await host(request, outcome));
  return allowed ? mintExportGrant(request.what, request.format) : null;
}
