/**
 * The kinds of record an answer can be about. `what` completes "a record that
 * mentions…", and `said` finds the sentence in the record that says so.
 */
export const KINDS = {
  fines: { option: "Fines and penalties", noun: "fine or penalty record" },
  actions: { option: "All actions", noun: "enforcement record" },
  bans: { option: "Bans and prohibitions", noun: "ban or prohibition record", what: "a ban or prohibition", said: /\b(?:bans?|banned|barred|debar\w*|disqualif\w*|prohibit\w*)\b/i },
  suspensions: { option: "Suspensions", noun: "suspension record", what: "a suspension", said: /\bsuspen(?:ds|ded|sions?)\b/i },
  licences: { option: "Licences lost", noun: "licence cancellation or withdrawal record", what: "a licence or authorisation being cancelled or withdrawn", said: /\b(?:revok\w*|revocation|withdr[ae]w\w*|cancel\w*|expelled)\b/i },
  convictions: { option: "Criminal convictions", noun: "criminal conviction record", what: "a criminal conviction or sentence", said: /\b(?:convict\w*|guilty|sentenced|jailed)\b/i },
  warnings: { option: "Warnings and censures", noun: "warning or censure record", what: "a warning or censure", said: /\b(?:warnings?|censure[ds]?|reprimand(?:s|ed)?)\b/i },
} as const;
export type Kind = keyof typeof KINDS;
export type Outcome = Exclude<Kind, "fines" | "actions">;
export const isKind = (value: string | null | undefined): value is Kind => !!value && Object.keys(KINDS).includes(value);
export const isOutcome = (value: string | null | undefined): value is Outcome => isKind(value) && value !== "fines" && value !== "actions";

const PERMIT = "(?:licen[cs]es?|authori[sz]ations?|registrations?|permissions?)";
const REMOVED = "(?:revoked?|revoking|revocations?|withdr[ae]wn?|withdrawals?|cancel(?:led|ed|lations?)?|lost|loses?|losing|stripped of|taken away|pulled)";
const FINE = /\b(?:fines?|fined|penalt(?:y|ies)|penali[sz]ed)\b/;
const ASKED: Record<Outcome, RegExp> = {
  bans: /\b(?:bans?|banned|barred|debarred|prohibitions?|(?:been|was|were|is|are|got) prohibited|disqualif(?:y|ied|ications?))\b/,
  suspensions: /\b(?:suspend(?:ed|s)?|suspensions?)\b/,
  licences: new RegExp(`\\b${REMOVED}\\b.{0,25}\\b${PERMIT}\\b|\\b${PERMIT}\\b.{0,25}\\b${REMOVED}\\b|\\b(?:revoked|revocations?)\\b`),
  convictions: /\b(?:convicted|convictions?|jailed|jail|imprisoned|prison|sentenced|(?:found|pleaded|pled) guilty)\b/,
  warnings: /\b(?:warnings?|warned|censured?s?|reprimand(?:s|ed)?)\b/,
};
const OTHER = /\b(?:struck off|shut down|closed down|arrested|prosecuted|charged|sued|(?:being |been |under )investigat(?:ed|ion))\b/;

/** The outcome that was asked about. When two are asked together, or one with fines, every action is shown. */
export function kindAsked(text: string): Kind | undefined {
  const asked = (Object.keys(ASKED) as Outcome[]).filter((kind) => ASKED[kind].test(text));
  if (!asked.length) return undefined;
  return FINE.test(text) || asked.length > 1 ? "actions" : asked[0];
}

/** An outcome the records cannot be sorted by, so "yes" would claim something we have not checked. */
export const outcomeNotHeld = (text: string) => (FINE.test(text) || kindAsked(text) ? undefined : text.match(OTHER)?.[0]);

/** A decision still before a tribunal is not in force on that record. */
export const isReferred = (reason: string) => /\breferred\b[^.]*\bTribunal\b/i.test(reason);
