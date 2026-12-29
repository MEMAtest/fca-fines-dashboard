/** Checks and tidying applied to what the regulatory verifier returns. No model calls here. */
import type { SourceEvidence } from "../../src/types/editorial.js";
import type { RegulatoryReview } from "./editorialSchemas.js";

export function verifierClaimsContainUnknownSources(
  claims: RegulatoryReview["claims"],
  sourcesById: Map<string, SourceEvidence>,
) {
  return claims.some((claim) =>
    claim.sourceIds.length === 0 || claim.sourceIds.some((sourceId) => !sourcesById.has(sourceId))
  );
}

export function normaliseVerifierSourceReferences(
  claim: RegulatoryReview["claims"][number],
  sourcesById: Map<string, SourceEvidence>,
) {
  const resolved = new Set<string>();
  const sourceIds = [...sourcesById.keys()];
  for (const rawId of claim.sourceIds) {
    if (sourcesById.has(rawId)) {
      resolved.add(rawId);
      continue;
    }
    const bareId = rawId.replace(/^(?:source|record):/, "");
    const exact = `source:${bareId}`;
    if (sourcesById.has(exact)) {
      resolved.add(exact);
      continue;
    }
    if (bareId.length >= 12) {
      const prefixMatches = sourceIds.filter((sourceId) =>
        sourceId.slice("source:".length).startsWith(bareId)
      );
      if (prefixMatches.length === 1) resolved.add(prefixMatches[0]!);
    }
  }
  for (const recordId of claim.recordIds) {
    const exact = `source:${recordId.replace(/^record:/, "")}`;
    if (sourcesById.has(exact)) resolved.add(exact);
  }
  return { ...claim, sourceIds: [...resolved] };
}

export function normaliseVerifierClaimIdentity(
  claim: RegulatoryReview["claims"][number],
  sourcesById: Map<string, SourceEvidence>,
) {
  const sourceDerivedRecordIds = claim.sourceIds
    .filter((sourceId) => sourcesById.has(sourceId) && sourceId.startsWith("source:"))
    .map((sourceId) => sourceId.slice("source:".length))
    .filter(Boolean);
  const recordIds = sourceDerivedRecordIds.length > 0
    ? [...new Set(sourceDerivedRecordIds)]
    : [...new Set(claim.recordIds.map((recordId) => recordId.replace(/^record:/, "")).filter(Boolean))];
  const explicitAction = /\b(?:fined?|charged?|imposed|issued|ordered|banned|prohibited|cancelled|censured|sanctioned|settled|commenced proceedings|opened an investigation)\b/i
    .test(claim.text);
  return {
    ...claim,
    kind: claim.kind === "finding" && explicitAction ? "action_type" as const : claim.kind,
    recordIds,
  };
}

export function structuredDateSupportsClaim(
  claim: Pick<RegulatoryReview["claims"][number], "text" | "notes" | "sourceIds">,
  sourcesById: Map<string, SourceEvidence>,
) {
  if (!/\b(?:date|month|year|action|fine|sanction|agreement|order)\b/i.test(claim.notes)
    || !/\b(?:contradict(?:s|ed|ion)?|conflict(?:s|ed|ing)?|different|more specific|not directly supported|unsupported|only provides?)\b/i.test(claim.notes)) return false;
  const authoritativeDates = claim.sourceIds
    .map((sourceId) => sourcesById.get(sourceId)?.excerpt.match(/Official evidence record date:\s*(\d{4}-\d{2}-\d{2})/)?.[1])
    .filter((date): date is string => Boolean(date));
  if (authoritativeDates.length === 0) return false;

  const allegedArticleDate = claim.notes.match(
    /article[^.]{0,120}?\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
  );
  const candidates = allegedArticleDate
    ? [`${allegedArticleDate[1]} ${allegedArticleDate[2]}`]
    : [...claim.text.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/gi)]
      .map((match) => `${match[1]} ${match[2]}`);
  return candidates.some((candidate) => authoritativeDates.some((date) => {
    const [year, month] = date.split("-").map(Number);
    if (!year || !month) return false;
    const sourceMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(Date.UTC(year, month - 1, 1)));
    return sourceMonth.toLowerCase() === candidate.toLowerCase();
  }));
}

export function quotedObjectionAppearsInSources(
  claim: Pick<RegulatoryReview["claims"][number], "notes" | "sourceIds">,
  sourcesById: Map<string, SourceEvidence>,
) {
  const quoted = [...claim.notes.matchAll(/["']([^"']{8,100})["']/g)]
    .map((match) => match[1]!.toLowerCase().trim());
  if (quoted.length === 0) return false;
  const corpus = claim.sourceIds
    .map((sourceId) => sourcesById.get(sourceId)?.excerpt || "")
    .join(" ")
    .toLowerCase();
  return quoted.some((phrase) => corpus.includes(phrase));
}

export function containsMonetaryFigure(value: string) {
  return /(?:£|\$|€)\s*\d|\b(?:AED|AUD|BRL|CAD|CHF|CLP|CNY|DKK|EUR|GBP|HKD|INR|JPY|KRW|MXN|NOK|NZD|SAR|SEK|SGD|TWD|USD|ZAR)\s+\d/i.test(value);
}

interface ParsedEditorialAmount {
  currency: string;
  amount: number;
}

function parseEditorialAmounts(value: string): ParsedEditorialAmount[] {
  const amounts: ParsedEditorialAmount[] = [];
  const pattern = /(?:\b(AED|AUD|BRL|CAD|CHF|CLP|CNY|DKK|EUR|GBP|HKD|INR|JPY|KRW|MXN|NOK|NZD|SAR|SEK|SGD|TWD|USD|ZAR)|([£$€]))\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|b|m|k)?\b/gi;
  for (const match of value.matchAll(pattern)) {
    const currency = (match[1] || (match[2] === "£" ? "GBP" : match[2] === "€" ? "EUR" : "USD")).toUpperCase();
    const raw = (match[3] || "").replace(/,/g, "");
    let amount = Number(raw);
    const scale = (match[4] || "").toLowerCase();
    if (["billion", "bn", "b"].includes(scale)) amount *= 1_000_000_000;
    else if (["million", "mn", "m"].includes(scale)) amount *= 1_000_000;
    else if (["thousand", "k"].includes(scale)) amount *= 1_000;
    if (Number.isFinite(amount) && amount > 0) amounts.push({ currency, amount });
  }
  return amounts;
}

export function claimUsesOnlyArticleAmounts(claimText: string, articleContent: string) {
  const claimed = parseEditorialAmounts(claimText);
  if (claimed.length === 0) return true;
  const article = parseEditorialAmounts(articleContent);
  return claimed.every((claim) => article.some((candidate) =>
    candidate.currency === claim.currency
      && Math.abs(candidate.amount - claim.amount) <= Math.max(1, claim.amount * 0.001)
  ));
}

export function claimMakesNoAmountButSourceConfirmsPenalty(
  claim: Pick<RegulatoryReview["claims"][number], "text" | "notes" | "sourceIds">,
  sourcesById: Map<string, SourceEvidence>,
) {
  if (containsMonetaryFigure(claim.text)
    || !/\b(?:fine[ds]?|financial penalty|monetary penalty)\b/i.test(claim.text)
    || !/\b(?:amount|monetary value)\b/i.test(claim.notes)
    || !/\b(?:not specified|not specify|not verified|unspecified)\b/i.test(claim.notes)) return false;
  return claim.sourceIds.some((sourceId) =>
    /\b(?:fine[ds]?|financial penalty|monetary penalty)\b/i.test(sourcesById.get(sourceId)?.excerpt || "")
  );
}
