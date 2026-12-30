/**
 * What a case with no sum was, from the regulator's own heading for it ("Removal/Prohibition Order", "Written
 * Agreement", "Withdrawal of CIF licence"). The heading is tried first; the summary only when the heading says nothing.
 */
export interface DecisionKind { state: "undisclosed" | "non-monetary" | "pending" | "alert"; value: string }

const none = (value: string): DecisionKind => ({ state: "non-monetary", value });
const KINDS: Array<[RegExp, DecisionKind]> = [
  [/\bcleared\b|\bacquitt/, none("Cleared")],
  [/\bproposes? to\b|\bnotice of intent\b|\bpossible withdrawal\b/, { state: "pending", value: "Proposed action" }],
  [/\bcivil money penalt|\bcivil penalt|\badministrative (?:fine|penalt)|\bviolation penalt|\binfringement notice|\bfined?s?\b(?! details)|\bmultas?\b|overtredelsesgebyr|\bamendes?\b|\bbußgeld/, { state: "undisclosed", value: "Amount not disclosed" }],
  [/\bre-?examination\b|\binitiation of the compensation|\binterlocutory review/, none("Procedural step")],
  [/\b(?:recall|withdrawal|lifting) of (?:the )?(?:partial )?suspension/, none("Suspension lifted")],
  [/\btermination of (?:deposit )?insurance\b/, none("Deposit insurance ended")],
  [/\b(?:revo(?:ke[sd]?|cation|king)|cancel(?:s|led|lation|ling)?)\b.{0,90}\b(?:licen[cs]e?s?|authori[sz]ations?|registrations?|approvals?)|\b(?:licen[cs]es?|authori[sz]ations?|registrations?)\b.{0,60}\b(?:revoked|cancell?ed)|\bdelisted\b/, none("Licence removed")],
  [/\bwithdraw(?:al|n|ing)?\b.{0,90}\b(?:licen[cs]es?|authori[sz]ations?|registrations?)|\bvoluntary cessation\b/, none("Licence ended")],
  [/\bsuspension\/prohibition\b|\bnotice of suspension\b/, none("Suspended")],
  [/\bdenial of\b/, none("Application refused")],
  [/\bsection 19\b/, none("Permission decision")],
  [/\bremoval\b|\bprohibition\b|\bprohibited from\b|\bdisqualif|\bdebar|\bbans?\b(?! on)|\bbanned\b|\bexclusión\b|\binhabilitaci|\bnot fit and proper\b|\bno longer be deemed as being fit\b/, none("Barred")],
  [/\btrading suspension\b|\bsuspension\b.{0,40}\btrading\b/, none("Trading suspended")],
  [/\bsuspen(?:sion|ded|ds)\b/, none("Suspended")],
  [/\brestitution\b/, none("Repayment, not a fine")],
  [/\btakeover\b|\bmandatory (?:obligation|ta\b)|\bfollowing the granting of an exce/, none("Takeover decision")],
  [/\bundertakings?\b/, none("Undertaking")],
  [/\b(?:written|formal|supervisory) agreements?\b|\bmemorandum of understanding\b/, none("Agreement, not a fine")],
  [/\bcease and desist\b|\bpc&d\b|\bc&d\b|\b(?:consent|safety and soundness) orders?\b|\borders? to\b|\bdirectives?\b|\bremedial direction|\bprompt corrective action\b|\bcross guaranty\b|\bcapital directive\b/, none("Order, not a fine")],
  [/\breprimand|\bamonestaci|\badmoesta/, none("Reprimand")],
  [/\bcensure/, none("Censured")],
  [/\bwarn(?:ing|ed|s)?\b|\bcautions?\b|\bapercibimiento\b/, none("Warning")],
  [/\bblacklist|\bunregistered\b|\bunregulated\b|\bunauthori[sz]ed\b/, { state: "alert", value: "Public warning" }],
];
// Only plain statements of what was decided: a summary also tells the story around it.
const SAID: Array<[RegExp, DecisionKind]> = [
  // Mexico's register: "NAME: Cancelación del registro. LGOAAC - ..."
  [/: cancelaci[oó]n del registro\./, none("Licence removed")],
  [/: suspensi[oó]n\./, none("Suspended")],
  [/: inhabilitaci[oó]n\./, none("Barred")],
  [/\bcleare?d?s?\b.{0,60}\b(?:of|for|persons?|accused)\b/, none("Cleared")],
  [/\bundertakings?\b/, none("Undertaking")],
  [/\bproposes? to\b/, { state: "pending", value: "Proposed action" }],
  [/konkrete anhaltspunkte|\bprüfung\b.{0,60}(?:eingeleitet|angeordnet)|\blaunch(?:es|ed) investigation\b/, { state: "pending", value: "Investigation opened" }],
  [/\bdecided to (?:proceed with )?(?:the )?(?:cancel|withdraw)|\b(?:cancellation|withdrawal) of the\b.{0,80}\blicen[cs]e|\brestrict the licen[cs]e\b/, none("Licence removed")],
  [/\bfit and proper\b|\bdebarmen|\bdebarred\b|\bhas banned\b|\bhas prohibited\b/, none("Barred")],
  [/\bamonestaci|\breprimand(?:ed)?\b/, none("Reprimand")],
  [/\bissued a warning to\b/, none("Warning")],
  [/\bbreach of the .{0,40}\blaw\b|\bremains in breach\b|\bwarning notice\b/, none("Warning")],
  [/\bwird angewiesen\b|\bmuss\b.{0,160}\b(?:sicherstellen|ergreifen|herstellen|beseitigen)|\bbafin (?:hat|orders|ordered)\b.{0,160}(?:untersagt|angeordnet|to\b)|\buntersag|\bdirectives?\b/, none("Order, not a fine")],
  [/\bwas sanctioned by\b|\badministrative sanctions?\b/, { state: "undisclosed", value: "Sanctioned, no sum listed" }],
];

export function decisionKind(heading: string | null | undefined, summary: string | null | undefined): DecisionKind | null {
  const find = (text: string | null | undefined, kinds: typeof KINDS) => {
    const plain = (text ?? "").replace(/\u00ad/g, "").replace(/\s+/g, " ").toLowerCase();
    return plain ? kinds.find(([pattern]) => pattern.test(plain))?.[1] ?? null : null;
  };
  return find(heading, KINDS) ?? find(summary, SAID);
}

/** A fine a court or tribunal struck out: the regulator says so beside the case. */
export const struckOut = (heading: string | null | undefined, summary: string | null | undefined) =>
  /\bannul+ed\b|\boverturned by the\b/i.test(`${heading ?? ""} ${summary ?? ""}`);
