import type { Plan } from "./ask.js";

/** What an answer carries besides enforcement: the country's risk facts and what the rules require. */
export interface AskPlace {
  iso2: string;
  name: string;
  href: string;
  /** Our published country score out of 10, or null when none is published. */
  score: number | null;
  rating: string;
  /** Official lists the country is on, such as "FATF grey list". */
  lists: string[];
  sanctions: string;
  /** Whether we hold enforcement records from a regulator there. */
  covered: boolean;
}
export interface AskRule {
  place: string;
  topic: string;
  /** Empty when it applies to regulated firms generally. */
  sectors: string[];
  who: string;
  requirement: string;
  rule: string;
  url: string;
  /** The source states what the regulator expects, rather than the law itself. */
  guidance?: true;
}
export interface AskContext {
  places: AskPlace[];
  rules: AskRule[];
  /** Places asked about for which we hold no rules on the topic. */
  noRules: string[];
}

/** The rule topics that belong to a recorded theme. A theme that is not here has no rules yet. */
const TOPIC_RULES: Record<string, string[]> = {
  AML: ["CDD_KYC", "AML_RISK_ASSESSMENT", "AML_EDD", "TRANSACTION_MONITORING", "SAR_STR_REPORTING", "BENEFICIAL_OWNERSHIP_VERIFICATION"],
  AML_CFT: ["CDD_KYC", "AML_RISK_ASSESSMENT", "AML_EDD", "TRANSACTION_MONITORING", "SAR_STR_REPORTING", "BENEFICIAL_OWNERSHIP_VERIFICATION"],
  SANCTIONS: ["SANCTIONS_SCREENING"],
  MARKET_ABUSE: ["MARKET_ABUSE"], INSIDER_TRADING: ["MARKET_ABUSE"], MARKET_MANIPULATION: ["MARKET_ABUSE"],
  CLIENT_MONEY: ["CLIENT_MONEY_ASSETS"],
  CONSUMER_PROTECTION: ["CONSUMER_PROTECTION", "COMPLAINTS_HANDLING"],
  MIS_SELLING: ["SUITABILITY_ADVICE", "CONSUMER_PROTECTION"],
  GOVERNANCE: ["GOVERNANCE"], SYSTEMS_AND_CONTROLS: ["GOVERNANCE", "CYBER_OPERATIONAL_RESILIENCE"],
  PRUDENTIAL: ["PRUDENTIAL"], CRYPTO: ["CRYPTO"], FINANCIAL_PROMOTIONS: ["FINANCIAL_PROMOTIONS"],
};
/** Controls that are part of another rule topic. */
const CONTROL_RULES: Record<string, string> = { SOURCE_OF_FUNDS_WEALTH: "AML_EDD", AML_CASH_CONTROLS: "TRANSACTION_MONITORING" };

/** The rule topics a question names, most particular first. */
export const ruleTopics = (p: Pick<Plan, "topics" | "controlCodes">) => [...new Set([
  ...p.controlCodes.map((code) => CONTROL_RULES[code] ?? code),
  ...p.topics.flatMap((topic) => TOPIC_RULES[topic] ?? []),
])];
/** Whether the question names a subject at all, whether or not we hold rules on it. */
export const namesSubject = (p: Pick<Plan, "topics" | "controlCodes">) => p.topics.length + p.controlCodes.length > 0;

/** Rule topics as a reader would say them. */
export const RULE_TOPICS: Record<string, string> = {
  CDD_KYC: "Customer due diligence", AML_EDD: "Enhanced due diligence", BENEFICIAL_OWNERSHIP_VERIFICATION: "Beneficial ownership", AML_RISK_ASSESSMENT: "Risk assessment",
  TRANSACTION_MONITORING: "Ongoing monitoring", SAR_STR_REPORTING: "Reporting suspicion", SANCTIONS_SCREENING: "Sanctions", CLIENT_MONEY_ASSETS: "Safeguarding and client money",
  REGULATORY_TRANSACTION_REPORTING: "Transaction reporting", MARKET_ABUSE: "Market abuse", CYBER_OPERATIONAL_RESILIENCE: "Operational resilience", COMPLAINTS_HANDLING: "Complaints",
  SUITABILITY_ADVICE: "Suitable advice", FINANCIAL_PROMOTIONS: "Financial promotions", GOVERNANCE: "Governance and accountability", CONSUMER_PROTECTION: "Treating customers fairly", PRUDENTIAL: "Capital and liquidity", CRYPTO: "Crypto",
};
