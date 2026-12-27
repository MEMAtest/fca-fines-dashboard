/** Choices, wording and formatting for the Enforcement Briefing. */
import type { EnforcementBriefingResponse } from "../../api.js";
import { PUBLIC_REGULATOR_SHELL_ITEMS } from "../../data/regulatorShellNav.js";

export const PERSONA_OPTIONS = [
  { id: "", label: "All firm types" },
  { id: "investment_firm", label: "Investment Management" },
  { id: "wealth_management", label: "Wealth Management" },
  { id: "retail_bank", label: "Retail Banking" },
  { id: "payments_fintech", label: "Payments & Fintech" },
  { id: "insurance", label: "Insurance" },
  { id: "crypto", label: "Crypto & Digital Assets" },
  { id: "corporate_bank", label: "Corporate & Investment Banking" },
  { id: "consumer_credit", label: "Consumer Credit" },
];

export const REGULATOR_OPTIONS = [
  { code: "", label: "All regulators" },
  ...PUBLIC_REGULATOR_SHELL_ITEMS.map((item) => ({ code: item.code, label: `${item.code} - ${item.country}` })),
];

export interface Choices {
  dateFrom: string;
  dateTo: string;
  regulator: string;
  personaId: string;
  query: string;
  currency: "GBP" | "EUR";
}

function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fiveYearStart() {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 5);
  date.setDate(date.getDate() + 1);
  return localIsoDate(date);
}

const base = (): Choices => ({ dateFrom: fiveYearStart(), dateTo: localIsoDate(new Date()), regulator: "FCA", personaId: "", query: "", currency: "GBP" });
const thisYear = (): Choices => ({ ...base(), dateFrom: `${new Date().getFullYear()}-01-01` });

/** One-press starting points. Each only sets the ordinary choices. */
export const STARTING_POINTS: Array<{ label: string; about: string; choices: () => Choices }> = [
  { label: "FCA, this year", about: "Everything the FCA has done since January.", choices: thisYear },
  { label: "AML failings", about: "FCA money laundering and monitoring cases, last five years.", choices: () => ({ ...base(), query: "AML, transaction monitoring" }) },
  { label: "Payments firms", about: "FCA cases for payments and fintech, last five years.", choices: () => ({ ...base(), personaId: "payments_fintech" }) },
  { label: "Investment firms", about: "FCA cases for investment managers, last five years.", choices: () => ({ ...base(), personaId: "investment_firm" }) },
  { label: "FCA, five years", about: "The longer view of FCA enforcement.", choices: base },
];

export const firstChoices = thisYear;

export const sameChoices = (a: Choices, b: Choices) => (Object.keys(a) as Array<keyof Choices>).every((key) => a[key] === b[key]);

export function formatAmount(value: number, currency: "GBP" | "EUR") {
  if (!Number.isFinite(value) || value <= 0) return "Non-monetary";
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "n/a";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function describeChoices(choices: Choices) {
  return [
    choices.regulator || "All regulators",
    `${formatDate(choices.dateFrom)} to ${formatDate(choices.dateTo)}`,
    PERSONA_OPTIONS.find((option) => option.id === choices.personaId)?.label ?? "All firm types",
    choices.query.trim() ? `"${choices.query.trim()}"` : "",
  ].filter(Boolean).join(" · ");
}

export function buildCopyText(result: EnforcementBriefingResponse) {
  return [
    "RegActions Enforcement Briefing",
    "",
    result.briefing.executiveSummary,
    "",
    "Key themes",
    ...result.briefing.keyThemes.map((theme, index) => `${index + 1}. ${theme.title}: ${theme.narrative} ${theme.implication}`),
    "",
    "MLRO watch-points",
    ...result.briefing.mlroWatchPoints.map((point) => `- ${point}`),
    "",
    "Citations",
    ...result.citations.map((citation) => `[${citation.id}] ${citation.firm} (${citation.regulator}, ${citation.dateIssued}) ${citation.url || ""}`.trim()),
    "",
    result.briefing.disclaimer,
  ].join("\n");
}

export function describeGenerationBoundary(result: EnforcementBriefingResponse) {
  if (!result.datasetSummary.modelInput.sentToModel || result.fallbackUsed) {
    if (result.datasetSummary.evidenceActions > 0) {
      return `RegActions selected ${result.datasetSummary.evidenceActions} cited evidence records and generated this briefing deterministically from the qualified dataset.`;
    }
    return "No model was called because no qualified enforcement actions matched these filters.";
  }
  return `The language model received the qualified dataset summary and ${result.datasetSummary.modelInput.evidenceRowsSent} cited evidence records selected by RegActions. It did not retrieve or select evidence independently.`;
}

export const splitTerms = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
