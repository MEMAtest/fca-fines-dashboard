import { buildFcaFineCasePath, listFcaMonetaryCasesForSeo } from "./fcaFineCases.js";
import { normaliseFcaFineFirmSlug } from "../../src/utils/fcaFineCasePath.js";

type Case = Parameters<typeof buildFcaFineCasePath>[0];

/**
 * Where a fine lives now, when its old address no longer answers.
 *
 * A record that is imported again gets a new id, and its page a new address. Google and anyone who shared the old
 * link then met "not found" (214 such addresses in January 2027). The year and firm are in the address, so the same
 * fine can be found. If it could be more than one fine, nothing is guessed.
 */
export function findMovedCase(cases: Case[], year: string, firm: string): string | null {
  const sameFirm = cases.filter((item) => normaliseFcaFineFirmSlug(item.firm) === firm.toLowerCase());
  const sameYear = sameFirm.filter((item) => String(item.year) === year);
  return sameYear.length === 1 ? buildFcaFineCasePath(sameYear[0]) : null;
}

export async function movedFcaFinePath(year: string, firm: string): Promise<string | null> {
  return findMovedCase(await listFcaMonetaryCasesForSeo(), year, firm);
}
