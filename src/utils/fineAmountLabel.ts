import type { FineRecord } from "../types.js";
import { decisionKind, struckOut } from "./decisionKind.js";
import { formatWorkspaceAmount } from "./workspaceAnalytics.js";

export type FineAmountState = "disclosed" | "undisclosed" | "non-monetary" | "pending" | "alert" | "unknown";

const SEVEREST: Array<[RegExp, string, FineAmountState?]> = [
  [/\bfine struck out\b/, "Fine struck out"], [/\bcleared\b/, "Cleared"],
  // The regulator says the sum, but only inside a document we could not open.
  [/\bamount given in the regulator's notice\b/, "Amount in the notice", "undisclosed"], [/\bno longer published\b/, "Decision no longer online", "unknown"],
  [/\bimmunity\b/, "Immunity, no fine"], [/\bapplication refused\b/, "Application refused"], [/\bcourt proceedings started\b/, "Court case started", "pending"],
  [/\bpenalt(?:y|ies) still to be set\b/, "Penalty still to be set", "pending"], [/\bcase dropped\b/, "Case dropped"],
  [/\bprocedural ruling\b/, "Procedural step"], [/\bearlier order ended\b/, "Earlier order ended"], [/\bbank closed\b/, "Bank closed"],
  [/\bprosecution\b|\bcriminal complaint\b/, "Prosecution started", "pending"], [/\binvestigation opened\b/, "Investigation opened", "pending"],
  [/\bproposed\b|\brecommended\b/, "Proposed action", "pending"], [/\bpublic warning\b/, "Public warning", "alert"],
  [/\baction against others\b/, "Others fined or barred, not this firm"], [/\bcorrection notice\b/, "Correction to an order"],
  [/\baction against staff\b/, "Action against staff"],
  [/\bexpelled\b/, "Expelled"], [/\bbarred\b|\bbanned\b/, "Barred"], [/\blicence (?:cancelled|withdrawn)\b/, "Licence removed"],
  [/\bsuspended\b/, "Suspended"], [/\bcourt sentence\b/, "Court sentence"], [/\bcensured\b/, "Censured"], [/\bagreed payment\b/, "Agreed payment"],
  [/\brepay|\bgive up profits\b/, "Repayment, not a fine"], [/\bundertaking\b/, "Undertaking"],
  [/\breprimand/, "Reprimand"], [/\bwarn|\bcaution\b/, "Warning"], [/\binstruction\b/, "Instruction"], [/\border(?:ed)?\b|\binjunction\b/, "Order, not a fine"],
  [/\bdismissed or set aside\b/, "Dismissed or set aside"],
  [/\bwound up\b/, "Wound up"], [/\bliquidators?\b|\bcontrollers?\b|\badministrator\b/, "Administrators appointed"],
  [/\blicence restricted\b/, "Licence restricted"], [/\blicence ended\b/, "Licence ended"], [/\bconvicted\b/, "Convicted"],
  [/\bagreement\b/, "Agreement, not a fine"], [/\baccounting error\b/, "Accounting error found"],
  [/\bdecision notice\b/, "Decision notice"], [/\bnot a penalty\b/, "Not a penalty"], [/\bpublicly named\b/, "Named publicly, no fine"],
];

/**
 * What a case with no fine came to, from the sentence added when it was read (scripts/scraper/lib/finraOutcomes.ts,
 * and outcomeNotes in scripts/corrections/data/readOutcomes.json).
 * A register that only names the document cannot tell a ban from a fine we have not read.
 */
export function statedOutcome(summary: string | null | undefined): { state: FineAmountState; value: string } | null {
  if (!summary) return null;
  if (summary.includes("Complaint only:")) return { state: "pending", value: "Complaint only" };
  if (summary.includes("penalty left to the court")) return { state: "pending", value: "Penalty left to the court" };
  // The FCA's own words. A tribunal may have ruled since, so this does not say the case is still open.
  if (/\breferred\b.{0,60}\bdecision notices?\b.{0,20}\bto the upper tribunal\b/i.test(summary)) return { state: "pending", value: "Referred to a tribunal" };
  if (summary.includes("Outcome not final:")) return { state: "pending", value: "Under appeal" };
  if (summary.includes("Fine not stated separately:")) return { state: "unknown", value: "Fine not stated separately" };
  // Chile's register ("the sanction type is not stated in the register entry") and Mexico's ("NAME: N/A. LMV - ...").
  if (summary.includes("Outcome not stated:") || summary.includes("the sanction type is not stated") || /: N\/A\. [A-Z]{3,7} - /.test(summary)) return { state: "unknown", value: "Outcome not stated" };
  if (summary.includes("no amount published")) return { state: "undisclosed", value: "Amount not disclosed" };
  if (summary.includes("Outcome not published:")) return { state: "unknown", value: "Outcome not published" };
  // To the end: names such as "Inc." hold full stops, and this sentence comes last.
  const said = summary.match(/Outcome in [^:]{3,80}: (.+)$/s)?.[1];
  if (!said) return null;
  // What is in brackets is detail: "an order (banned from voting its shares)" is an order.
  const decided = said.replace(/\([^)]*\)/g, "");
  const [, value, state] = SEVEREST.find(([pattern]) => pattern.test(decided)) ?? [null, "Non-monetary"];
  return { state: state ?? "non-monetary", value };
}

/** The one place that decides what we say about a case's money, on every page. */
export function describeFineAmount(record: FineRecord, currency = "GBP"): { state: FineAmountState; value: string } {
  if (record.requires_amount_review) return { state: "undisclosed", value: "Fine amount under review" };
  const status = record.monetary_penalty_status ?? (record.amount_disclosed === false ? "undisclosed" : "disclosed");
  if (status !== "disclosed") {
    // Notes in the summary (scripts/scraper/lib/sharedAmounts.ts and others) say why a case carries no amount.
    if (record.summary?.includes("Restitution to customers:")) return { state: "non-monetary", value: "Customer restitution, not a fine" };
    if (/\bcourt challenge to a fine\b/.test(record.summary ?? "")) return { state: "non-monetary", value: "Court challenge to a fine" };
    if (record.summary?.includes("counted once")) return { state: "non-monetary", value: "Shared amount, counted once" };
    // Written by scripts/scraper/scrapeCmvm.ts: the figure is public and in the summary, but may never be paid.
    if (record.summary?.includes("The whole fine is suspended.")) return { state: "non-monetary", value: "Fine suspended" };
    // Written by scripts/scraper/lib/cmaCases.ts.
    if (record.summary?.includes("still being appealed")) return { state: "undisclosed", value: "Fine under appeal" };
    if (record.summary?.includes("The fine is partly suspended.")) return { state: "non-monetary", value: "Fine partly suspended" };
    // Written by the Chilean collectors (scrapeUaf.ts, scrapeCmf.ts).
    if (record.summary?.includes("was imposed with no fine.")) return { state: "non-monetary", value: "Warning" };
    if (/amount could not be read reliably from the (?:register entry or )?decision text/.test(record.summary ?? "")) return { state: "undisclosed", value: "Amount in the notice" };
    const stated = statedOutcome(record.summary);
    if (stated) return stated;
    if (struckOut(record.breach_type, record.summary)) return { state: "non-monetary", value: "Fine struck out" };
  }
  if (status === "disclosed") return { state: "disclosed", value: formatWorkspaceAmount(record.amount, currency) };
  if (status === "undisclosed") return { state: "undisclosed", value: "Amount not disclosed" };
  const kind = decisionKind(record.breach_type, record.summary);
  // An alert list says who to avoid; an order with no money in it is not one.
  if (kind && !(status === "none" && kind.state === "alert")) return kind;
  if (status === "none") return { state: "non-monetary", value: "Non-monetary" };
  if (record.record_class === "proceeding") return { state: "pending", value: "Outcome pending" };
  if (record.record_class === "regulatory_alert") return { state: "alert", value: "Alert only" };
  return {
    state: "unknown",
    value: record.record_class === "informational_notice" ? "Notice only" : "Fine details unavailable",
  };
}
