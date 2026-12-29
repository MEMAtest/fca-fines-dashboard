import type { Plan } from "./ask.js";

/** Words that say a question is about cases, not about what the rules require. */
const CASES = /\b(?:breach(?:e[sd]|ing)?|br[eo]ak(?:s|ing)?|broken?|violat\w+|fail(?:ed|ing|ure|ures|s)?|flout\w*|not (?:meeting|following|complying)|fined|penali[sz]ed|punished|sanctioned|banned|in trouble|(?:do|did|done|doing) wrong)\b/;
/** "Report a breach" and "sanctioned customers" are part of what the rules ask, not of a case. */
const NOT_CASES = /\b(?:report\w*|notify\w*|disclos\w*) (?:of )?(?:an? |any |all |the |our |data |security )*breach(?:es)?\b|\bbreach (?:report|notif)\w*|\bsanctioned (?:persons?|people|customers?|clients?|individuals?|entit(?:y|ies)|part(?:y|ies)|countr(?:y|ies)|names?)\b/g;
/** "Did Barclays comply with the rules?" asks about its record. */
const COMPLIED = /^(?:so |and )?(?:did|has|have|had|was|were)\b.*\b(?:compl(?:y|ied|iant)|me[et]t?|follow(?:ed)?|kept)\b/;
const MONEY = /\b(?:fines?|penalt(?:y|ies)|cases|actions?|paid|enforcement)\b/;
const RULES = /\b(?:requirements?|obligations?|rules?|laws?|regulations|legislation|regulatory duties)\b/;
const MUST = /\b(?:must|have to|has to|need|needs|need to|needs to|required|require|requires|supposed to|expect|expects|expected|should (?:(?:an?|the|all|every|our|my|\w+ing|payments?|crypto|investment|credit|insurance|small|large|uk|us|eu) ){0,3}(?:firms?|banks?|we|i|compan(?:y|ies)|insurers?|brokers?))\b/;
const DOING = /\bhow (?:do|should|can|must) (?:i|we|you|firms?|banks?|compan(?:y|ies))\b.*\b(?:report|verify|identify|screen|monitor|safeguard|protect|handle|check|comply|assess|notify|freeze)\b/;

/** What a firm must do, rather than who was penalised: "what are the KYC requirements in the UK?" */
export function asksRules(text: string): boolean {
  // "Fined for breaching AML requirements" and "which rules did Starling break" are about cases.
  if (aboutCases(text) || COMPLIED.test(text)) return false;
  // "Capital requirements fines" wants the fines; "sanctions requirements and fines" wants both.
  if (MONEY.test(text) && !(RULES.test(text) && /\b(?:and|plus|with)\b|&/.test(text))) return false;
  if (RULES.test(text) || DOING.test(text) || /\bwhat (?:is|does) (?:the )?(?:consumer duty|travel rule|dora|mica|smcr|sm&cr)\b/.test(text) || /\bthresholds?\b/.test(text)) return true;
  if (/\bneed to (?:worry|know|see|find|look)\b/.test(text)) return false;
  return /\b(?:what|how|when|which|who|do|does|is|are|can)\b/.test(text) && MUST.test(text);
}

/** Whether a question is about what went wrong. */
export function aboutCases(text: string) {
  return CASES.test(text.replace(NOT_CASES, " "));
}

/** How risky a country is, or whether it is on a list: "is Nigeria on the FATF grey list?" */
export const asksRisk = (text: string) =>
  /\b(?:risk|risky|riskiest|risk rating|risk score|fatf|gr[ea]y ?list(?:ed)?|black ?list(?:ed)?|high[- ]risk list)\b|\b(?:is|are) .+ (?:sanctioned|under sanctions|safe)$|\bsanctions (?:on|against)\b/.test(text) && !MONEY.test(text) && !/\brisk (?:assessments?|management|controls?)\b/.test(text);

/** Everyday words for a set of rules, and the law's own names, which say the subject and sometimes the place. */
const NAMED: { said: RegExp; control?: string; topic?: string; country?: string }[] = [
  { said: /\bsm ?& ?cr\b|\bsmcr\b|\bsmr\b|senior managers?/, topic: "GOVERNANCE", country: "GB" },
  { said: /\bconsumer duty\b/, topic: "CONSUMER_PROTECTION", country: "GB" },
  { said: /\bmica\b/, topic: "CRYPTO", country: "Europe" },
  { said: /\bdora\b/, control: "CYBER_OPERATIONAL_RESILIENCE", country: "Europe" },
  { said: /\bcomplaints?\b/, control: "COMPLAINTS_HANDLING" },
  { said: /\breport(?:ing)? (?:our |their |all |its )?(?:trades|transactions)\b/, control: "REGULATORY_TRANSACTION_REPORTING" },
  { said: /\bsuspicio(?:us|n)\b/, control: "SAR_STR_REPORTING" },
  { said: /\b(?:open(?:ing)? (?:an |a )?(?:\w+ )?accounts?|onboard(?:ing)?|new customers?)\b/, control: "CDD_KYC" },
  { said: /\brecords?\b.*\b(?:kept|keep|retain(?:ed)?)\b|\b(?:keep|retain) .*\brecords?\b/, topic: "BOOKS_AND_RECORDS" },
  { said: /\badverti\w+|\bmarketing\b/, topic: "FINANCIAL_PROMOTIONS" },
];
export function impliedRules(text: string, p: Pick<Plan, "topics" | "controlCodes" | "countries" | "codes">) {
  const named = NAMED.filter(({ said }) => said.test(text));
  const has = (value?: string) => !value || p.topics.includes(value) || p.controlCodes.includes(value);
  const placed = p.countries.length + p.codes.length > 0;
  // A transaction that must be reported on suspicion is not a trade report.
  const kept = named.filter(({ control }) => !(control === "REGULATORY_TRANSACTION_REPORTING" && named.some((item) => item.control === "SAR_STR_REPORTING")));
  return {
    controls: kept.flatMap(({ control }) => (control && !has(control) ? [control] : [])),
    topics: kept.flatMap(({ topic }) => (topic && !has(topic) ? [topic] : [])),
    countries: placed ? [] : [...new Set(kept.flatMap(({ country }) => country ?? []))],
    used: /^(?:complaints?|transactions?|trades|suspicio(?:us|n)|adverti\w+|marketing|accounts?|opening|senior|onboard\w*|fast|soon|quickly|incidents?|places?)$/,
  };
}
