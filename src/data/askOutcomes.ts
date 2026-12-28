/** The kinds of record an answer can be about. */
export const KINDS = {
  fines: { option: "Fines and penalties", noun: "fine or penalty record" },
  actions: { option: "All actions", noun: "enforcement record" },
  bans: { option: "Bans and prohibitions", noun: "ban or prohibition record" },
  warnings: { option: "Warnings and censures", noun: "warning or censure record" },
} as const;
export type Kind = keyof typeof KINDS;
export const isKind = (value: string | null | undefined): value is Kind => !!value && value in KINDS;

const FINE = /\b(?:fines?|fined|penalt(?:y|ies)|penali[sz]ed)\b/;
const BAN = /\b(?:bans?|banned|barred|debarred|prohibitions?|(?:been|was|were|is|are|got) prohibited|disqualif(?:y|ied|ications?))\b/;
const WARNING = /\b(?:warnings?|warned|censured?s?|reprimand(?:s|ed)?)\b/;
const OTHER = /\b(?:suspended|suspensions?|revoked|lost (?:its|their|his|her) licen[cs]es?|struck off|shut down|closed down|convicted|convictions?|jailed|imprisoned|prison|arrested|prosecuted|charged|sued|(?:being |been |under )investigat(?:ed|ion))\b/;

/** Bans or warnings when that is what was asked about. Asked together with fines, every action is shown. */
export function kindAsked(text: string): Kind | undefined {
  const ban = BAN.test(text), warning = WARNING.test(text);
  if (!ban && !warning) return undefined;
  return FINE.test(text) || (ban && warning) ? "actions" : ban ? "bans" : "warnings";
}

/** An outcome the records cannot be sorted by, so "yes" would claim something we have not checked. */
export const outcomeNotHeld = (text: string) => (FINE.test(text) || kindAsked(text) ? undefined : text.match(OTHER)?.[0]);

/** A decision still before a tribunal is not in force on that record. */
export const isReferred = (reason: string) => /\breferred\b[^.]*\bTribunal\b/i.test(reason);
