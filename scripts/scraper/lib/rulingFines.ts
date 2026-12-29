/**
 * The fine a Bank of Italy or CSSF notice imposes, read from the ruling itself.
 *
 * A Bank of Italy notice first quotes what the inspectors proposed, which can be a different sum, so only the
 * sentence that imposes the sanction counts ("sia inflitta ... la sanzione amministrativa pecuniaria di € 100.000").
 * Notices about directors are filed under the bank, which was not fined, so they give no amount.
 */

const plain = (text: string) => text.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
const italianNumber = (text: string) => Number(text.replace(/\./g, "").replace(",", "."));

/** Words that mean the sanction is on a person at the bank. */
const PERSON = /qualitadi|exdirett|examminis|exrespons|direttor|direttric|amministratore|responsabile|consiglier|president|sindac|component|rappresentante/;

/** Words many names share, which prove nothing about who was fined. */
const COMMON = /^(?:succursale|filiale|italiana?|italy|societ[àa]|cooperativa|cooperativo|credito|finanziari[ao]|liquidazione|banca|banco|bank)$/i;

export function readBdiFine(text: string, firm: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  // "DISPONE CHE a Banca Profilo Spa sia inflitta", not "a Paolo Caroli" or "ad X, in qualità di amministratore delegato di".
  const party = plain(flat.slice(0, flat.search(/si(?:a|ano) inflitt[aeio]/i)).split(/\bCHE\b/).pop() ?? "");
  const word = plain(firm.split(/[^\p{L}\p{N}]+/u).filter((part) => !COMMON.test(part)).sort((a, b) => b.length - a.length)[0] ?? "");
  if (!word || !party.includes(word) || PERSON.test(party)) return null;
  const rulings = [...flat.matchAll(/si(?:a|ano) inflitt[aeio](.*?)(?=si(?:a|ano) inflitt[aeio]|IL GOVERNATORE|IL DIRETTORE|$)/gi)].map((match) => match[1]!);
  if (rulings.length !== 1) return null;
  const ruling = rulings[0]!;
  const sums = [...ruling.matchAll(/€\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)/g)].map((match) => italianNumber(match[1]!));
  if (sums.length === 1) return /sanzione amministrativa pecuniaria/i.test(ruling) && !/nei confronti d/i.test(ruling) && sums[0]! >= 1_000 ? sums[0]! : null;
  // One bank, one sum for each breach: "- per la violazione del limite in materia di grandi esposizioni, € 100.000".
  if (sums.length > 1 && (ruling.match(/per la violazione/gi) ?? []).length === sums.length && !/nei confronti d|componenti|president/i.test(ruling)) return sums.reduce((total, sum) => total + sum, 0);
  return null;
}

const IMPOSED = /(?:imposed|impose)\b[^.]{0,160}?\b(?:administrative (?:fine|penalty|sanction)|fine)\b[^.]{0,60}?(?:EUR|€)?\s?(\d{1,3}(?:[,.\s]\d{3})+|\d{4,})(?:\s?\([^)]*\))?\s?(?:EUR|euros?|€)?/gi;

export function readCssfFine(text: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  // One notice for several people, "between 3,250 and 3,500 euros on each of the members".
  if (/(?:fines?|sanctions?) (?:of|amounting to) between\b|\bon each of the\b/i.test(flat.slice(0, 1_500))) return null;
  const total = flat.match(/(?:fines|penalties) (?:amounting to|of) a total(?: amount)? of (?:EUR|€)\s?(\d{1,3}(?:,\d{3})+)/i);
  if (total) return Number(total[1]!.replace(/,/g, ""));
  const sums = new Set([...flat.matchAll(IMPOSED)].filter((match) => /EUR|euro|€|(?:fine|penalty) (?:of|amounting to) \d/i.test(match[0])).map((match) => Number(match[1]!.replace(/[,.\s]/g, ""))));
  if (sums.size !== 1) return null;
  const [sum] = sums;
  return sum! >= 250 ? sum! : null;
}
