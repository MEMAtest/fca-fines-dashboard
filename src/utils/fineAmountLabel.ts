import type { FineRecord } from "../types.js";
import { formatWorkspaceAmount } from "./workspaceAnalytics.js";

export type FineAmountState = "disclosed" | "undisclosed" | "non-monetary" | "pending" | "alert" | "unknown";

/** The one place that decides what we say about a case's money, on every page. */
export function describeFineAmount(record: FineRecord, currency = "GBP"): { state: FineAmountState; value: string } {
  if (record.requires_amount_review) return { state: "undisclosed", value: "Fine amount under review" };
  const status = record.monetary_penalty_status ?? (record.amount_disclosed === false ? "undisclosed" : "disclosed");
  if (status !== "disclosed") {
    // Notes in the summary (scripts/scraper/lib/sharedAmounts.ts and others) say why a case carries no amount.
    if (record.summary?.includes("Restitution to customers:")) return { state: "non-monetary", value: "Customer restitution, not a fine" };
    if (record.summary?.includes("counted once")) return { state: "non-monetary", value: "Shared amount, counted once" };
    // Written by scripts/scraper/scrapeCmvm.ts: the figure is public and in the summary, but may never be paid.
    if (record.summary?.includes("The whole fine is suspended.")) return { state: "non-monetary", value: "Fine suspended" };
    // Written by scripts/scraper/lib/cmaCases.ts.
    if (record.summary?.includes("That fine is still being appealed.")) return { state: "undisclosed", value: "Fine under appeal" };
    if (record.summary?.includes("The fine is partly suspended.")) return { state: "non-monetary", value: "Fine partly suspended" };
  }
  if (status === "disclosed") return { state: "disclosed", value: formatWorkspaceAmount(record.amount, currency) };
  if (status === "undisclosed") return { state: "undisclosed", value: "Amount not disclosed" };
  if (status === "none") return { state: "non-monetary", value: "Non-monetary" };
  if (record.record_class === "proceeding") return { state: "pending", value: "Outcome pending" };
  if (record.record_class === "regulatory_alert") return { state: "alert", value: "Alert only" };
  return {
    state: "unknown",
    value: record.record_class === "informational_notice" ? "Notice only" : "Fine details unavailable",
  };
}
