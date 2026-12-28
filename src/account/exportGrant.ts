/**
 * Proof that an export was allowed: the visitor is signed up and the export was
 * recorded. The download helper (utils/fileDownload.ts) refuses to make a file
 * without one, and each grant makes one file. Only exportAccess.ts may mint
 * them; siteActions.test.ts fails the build if anything else does.
 */
declare const proof: unique symbol;

export interface ExportGrant {
  readonly what: string;
  readonly format: string;
  readonly [proof]: true;
}

const unused = new WeakSet<object>();

export function mintExportGrant(what: string, format: string): ExportGrant {
  const grant = Object.freeze({ what, format }) as ExportGrant;
  unused.add(grant);
  return grant;
}

export function spendExportGrant(grant: ExportGrant): void {
  if (!grant || !unused.delete(grant)) throw new Error("This export has not been allowed");
}
