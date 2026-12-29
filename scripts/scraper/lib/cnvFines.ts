/**
 * The sums live in the resolution, not in CNV's table: "la sanción de MULTA ... que se fija en la suma de PESOS
 * CUARENTA Y CINCO MILLONES ($ 45.000.000)", often "solidariamente" (one fine owed by all) or "a cada uno".
 * One resolution can set several, each in its own article with the people it falls on.
 */
import { SHARED_MARKER } from "./sharedAmounts.js";

export interface CnvFine { amount: number; each: boolean; article: string }

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();

/** Null when an article sets a fine whose sum cannot be read, so none is put on the wrong person. */
export function readCnvFines(text: string): CnvFine[] | null {
  const plain = text.replace(/\s+/g, " ");
  const orders = plain.slice(Math.max(0, plain.search(/\bRESUELVE\s*:/)));
  const setting = orders.split(/(?=\bART[IÍ]CULO \d+\s*[°º])/).filter((article) => /\b(?:Aplicar|Imponer)\b/i.test(article) && /\bMULTA\b/.test(article));
  const fines = setting.map((article) => {
    const sums = [...article.matchAll(/\bPESOS\b[^()]{0,120}\(\s*\$\s*(\d{1,3}(?:\.\d{3})+)(?:,\d{2}|\.-)?\s*\)(.{0,60})/g)];
    return sums.length === 1
      ? { amount: Number(sums[0][1].replace(/\./g, "")), each: /\ba cada uno\b/i.test(sums[0][2]), article: fold(article) }
      : null;
  });
  return fines.length && fines.every((fine) => fine !== null) ? fines : null;
}

const COMPANY = /\bS\.?\s?A\.?(?:\s?U\.?)?$|\bS\.?R\.?L\.?$|\bS\.?A\.?S\.?$/i;
export interface CnvShare { amount: number | null; note: string | null }

/** Each party's own sum; one fine on several stands on a single entry (a company if there is one), with a note on all. */
export function shareCnvFines(parties: string[], fines: CnvFine[]): Map<string, CnvShare> {
  const shares = new Map<string, CnvShare>();
  for (const fine of fines) {
    // The table puts the surname first ("ATKINSON HORACIO EDUARDO"), the article last.
    const named = parties.filter((party) => fine.article.includes(COMPANY.test(party.trim()) ? fold(party).replace(/\s*S\.?\s?A.*$/, "") : fold(party).split(/[\s,]+/)[0]));
    const joint = named.length > 1 && !fine.each;
    const carrier = named.find((party) => COMPANY.test(party.trim())) ?? named[0];
    const note = joint ? `One joint fine of ARS ${fine.amount.toLocaleString("en-US")} on ${named.length} parties, ${SHARED_MARKER}, on the ${carrier} entry.` : null;
    for (const party of named) {
      const before = shares.get(party)?.amount ?? null;
      const own = !joint || party === carrier ? fine.amount : null;
      shares.set(party, { amount: before === null ? own : before + (own ?? 0), note: note ?? shares.get(party)?.note ?? null });
    }
  }
  return shares;
}
