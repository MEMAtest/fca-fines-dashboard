/** Counts made by reading the notices behind one article. Not from our enforcement record. */
import type { BarChart } from "./model.js";

/** Who is in each group, so the count can be checked against the notices listed under the article. */
const PAYMENT_FIRM_FAILURES: Array<[string, string[]]> = [
  ["Weak anti-money laundering programme", ["Binance", "Helix", "Brink's", "Bittrex", "Paxful", "Intergiro", "Dock", "Unzer"]],
  ["Suspicious activity reported late or not at all", ["Binance", "Helix", "Brink's", "Bittrex", "Paxful", "Intergiro", "Dock"]],
  ["Registration missing or lapsed", ["Binance", "Helix", "Brink's", "Paxful", "Stallion", "Omdoom", "Sole trader"]],
  ["Regulatory returns missed", ["Stallion", "Omdoom", "iCorp", "Sole trader"]],
  ["Regulator not told, or given wrong information", ["Binance", "iCorp", "Sole trader", "Get betal"]],
  ["Limit agreed with the regulator broken", ["CB Payments"]],
  ["Customers' money not safeguarded", ["Biilz"]],
];

export const CASE_COUNTS: Record<string, BarChart[]> = {
  "payment-firm-fines": [{
    title: "What went wrong, by number of cases",
    reading: "Weak anti-money laundering programmes, unreported suspicious activity and missing or lapsed registrations account for most of the 15 cases.",
    note: "Counted by us from the official notices. One case can appear on more than one line.",
    bars: PAYMENT_FIRM_FAILURES.map(([label, firms]) => ({ label, value: firms.length, text: String(firms.length), strong: false })),
  }],
};
