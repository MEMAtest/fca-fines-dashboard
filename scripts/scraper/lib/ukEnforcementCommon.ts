/** What every UK enforcement collector shares: the regulators, amounts, dates and the record shape. */
import type { UKEnforcementDomain } from "../../../src/data/ukEnforcement.js";
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { normalizeWhitespace, parseMonthNameDate } from "./euFineHelpers.js";

const GBP = "GBP";

export const REGULATORS = {
  PRA: {
    regulator: "PRA",
    regulatorFullName: "Prudential Regulation Authority",
    sourceDomain: "prudential" as UKEnforcementDomain,
  },
  PSR: {
    regulator: "PSR",
    regulatorFullName: "Payment Systems Regulator",
    sourceDomain: "payments" as UKEnforcementDomain,
  },
  OFSI: {
    regulator: "OFSI",
    regulatorFullName: "Office of Financial Sanctions Implementation",
    sourceDomain: "sanctions" as UKEnforcementDomain,
  },
  ICO: {
    regulator: "ICO",
    regulatorFullName: "Information Commissioner's Office",
    sourceDomain: "data_protection" as UKEnforcementDomain,
  },
  CMA: {
    regulator: "CMA",
    regulatorFullName: "Competition and Markets Authority",
    sourceDomain: "competition_consumer" as UKEnforcementDomain,
  },
  FRC: {
    regulator: "FRC",
    regulatorFullName: "Financial Reporting Council",
    sourceDomain: "audit_reporting" as UKEnforcementDomain,
  },
  TPR: {
    regulator: "TPR",
    regulatorFullName: "The Pensions Regulator",
    sourceDomain: "pensions" as UKEnforcementDomain,
  },
  SRA: {
    regulator: "SRA",
    regulatorFullName: "Solicitors Regulation Authority",
    sourceDomain: "legal" as UKEnforcementDomain,
  },
};

export interface PartialUKEnforcementRecord {
  regulator: string;
  regulatorFullName: string;
  sourceDomain: UKEnforcementDomain;
  firmIndividual: string;
  firmCategory?: string | null;
  amount?: number | null;
  currency?: string;
  dateIssued: string;
  breachType: string;
  breachCategories?: string[];
  summary: string;
  noticeUrl: string;
  sourceUrl: string;
  sourceWindowNote: string;
  aliases?: string[];
}

export function toRecord(input: PartialUKEnforcementRecord): UKEnforcementSeedRecord {
  return {
    regulator: input.regulator,
    regulatorFullName: input.regulatorFullName,
    sourceDomain: input.sourceDomain,
    firmIndividual: cleanFirmName(input.firmIndividual),
    firmCategory: input.firmCategory ?? null,
    amount: input.amount ?? null,
    currency: input.currency ?? GBP,
    dateIssued: input.dateIssued,
    breachType: input.breachType,
    breachCategories: input.breachCategories ?? categoriesForText(input.summary),
    summary: normalizeWhitespace(input.summary),
    noticeUrl: input.noticeUrl,
    sourceUrl: input.sourceUrl,
    sourceWindowNote: input.sourceWindowNote,
    aliases: input.aliases,
  };
}

export function cleanFirmName(value: string) {
  return normalizeWhitespace(value)
    .replace(/\s+PDF\s+\d+KB.*$/i, "")
    .replace(/\s+Â\s+PDF.*$/i, "")
    .replace(/\s*[-–:]\s*(Regulatory intervention report|Determination notice|Final notice|Decision notice)(?:\s+Opens in a new window)?$/i, "")
    .replace(/\s+Opens in a new window$/i, "")
    .replace(/[,\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function categoriesForText(value: string) {
  const text = value.toLowerCase();
  const categories = new Set<string>();

  if (text.includes("sanction")) categories.add("SANCTIONS");
  if (text.includes("competition") || text.includes("cartel")) {
    categories.add("COMPETITION");
  }
  if (text.includes("consumer")) categories.add("CONSUMER_PROTECTION");
  if (text.includes("data") || text.includes("gdpr") || text.includes("pecr")) {
    categories.add("DATA_PROTECTION");
  }
  if (text.includes("audit") || text.includes("accountanc")) {
    categories.add("AUDIT");
  }
  if (text.includes("pension") || text.includes("trustee")) {
    categories.add("PENSIONS");
  }
  if (text.includes("payment") || text.includes("interchange")) {
    categories.add("PAYMENTS");
  }
  if (text.includes("prudential") || text.includes("capital")) {
    categories.add("PRUDENTIAL");
  }
  if (text.includes("report")) categories.add("REPORTING");
  if (text.includes("governance") || text.includes("controls")) {
    categories.add("SYSTEMS_CONTROLS");
  }

  return categories.size > 0 ? [...categories] : ["OTHER"];
}

export function parseGbpAmount(value: string) {
  if (!/£|gbp|pound/i.test(value)) return null;

  const amounts = parseGbpAmounts(value);
  return amounts.length > 0 ? Math.max(...amounts) : null;
}

export function parseFirstGbpAmount(value: string) {
  return parseGbpAmounts(value)[0] ?? null;
}

export function parseGbpAmounts(value: string) {
  const amounts: number[] = [];
  const pattern =
    /(?:£|GBP\s*)\s*([\d]+(?:[,\s]\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(billion|bn|million|m|thousand|k)?/gi;

  for (const match of value.matchAll(pattern)) {
    const scale = (match[2] || "").toLowerCase();
    const normalized = match[1].replace(/[,\s]/g, "");
    const base = Number.parseFloat(normalized);
    if (!Number.isFinite(base)) continue;

    if (scale === "billion" || scale === "bn") {
      amounts.push(base * 1_000_000_000);
    } else if (scale === "million" || scale === "m") {
      amounts.push(base * 1_000_000);
    } else if (scale === "thousand" || scale === "k") {
      amounts.push(base * 1_000);
    } else {
      amounts.push(base);
    }
  }

  return amounts;
}

export function parseContextualGbpAmount(value: string, keywords: string[]) {
  const escapedKeywords = keywords
    .map((keyword) => keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const keywordBeforeAmount = new RegExp(
    `(?:${escapedKeywords})[^£]{0,120}(?:£|GBP\\s*)\\s*[\\d,\\s]+(?:\\.\\d+)?\\s*(?:billion|bn|million|m|thousand|k)?`,
    "gi",
  );
  const amountBeforeKeyword = new RegExp(
    `(?:£|GBP\\s*)\\s*[\\d,\\s]+(?:\\.\\d+)?\\s*(?:billion|bn|million|m|thousand|k)?[^£.]{0,120}(?:${escapedKeywords})`,
    "gi",
  );
  const amounts = [
    ...value.matchAll(keywordBeforeAmount),
    ...value.matchAll(amountBeforeKeyword),
  ].flatMap((match) => parseGbpAmounts(match[0]));

  return amounts.length > 0 ? Math.max(...amounts) : null;
}

export function parseIsoFromDateText(value: string) {
  const text = normalizeWhitespace(value);
  const dayMonthYear = text.match(/\b(\d{1,2}\s+[A-Za-z]+\s+\d{4})\b/);
  if (dayMonthYear) {
    return parseMonthNameDate(dayMonthYear[1]);
  }

  const dotted = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (dotted) {
    const yearRaw = Number.parseInt(dotted[3], 10);
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    return `${year}-${dotted[2].padStart(2, "0")}-${dotted[1].padStart(2, "0")}`;
  }

  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];

  return null;
}

export function parseIsoFromTimestamp(value: string | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function dedupeRecords(records: UKEnforcementSeedRecord[]) {
  const seen = new Set<string>();
  const deduped: UKEnforcementSeedRecord[] = [];

  for (const record of records) {
    const key = [
      record.regulator,
      record.noticeUrl,
      record.dateIssued,
      record.firmIndividual.toLowerCase(),
    ].join("|");

    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(record);
    }
  }

  return deduped;
}
