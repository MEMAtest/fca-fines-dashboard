import { isThemeCategory } from "../../../src/utils/labelConversion.js";
import { decodeHtmlEntities } from "./entityName.js";
import { ENGLISH, GERMAN, KOREAN, MALAYSIAN, OCC_SUBJECTS, PORTUGUESE, SPANISH, TURKISH, type SubjectRule } from "./enforcementSubjectRules.js";

/** These registers name the party and the order, never the subject. */
export const REGISTERS_WITHOUT_SUBJECT: readonly string[] = ["BCB", "BMA", "CMF", "CNBCZ", "CNMV", "FDIC", "FRB", "OSC"];

export interface SubjectInput {
  regulator: string;
  firm: string;
  breachType?: string | null;
  summary?: string | null;
  /** What the scraper stored from the source, as an object or JSON text. */
  raw?: unknown;
}

function payload(raw: unknown): Record<string, unknown> {
  let value = raw;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A name such as "Fraud Prevention Ltd" must not decide the subject. */
function without(text: string, firm: string) {
  if (firm.length < 4) return text;
  return text.replace(new RegExp(firm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
}

export function firstSubject(rules: readonly SubjectRule[], text: string): string | null {
  const lower = decodeHtmlEntities(text).toLowerCase().replaceAll("i̇", "i");
  return rules.find(([, pattern]) => pattern.test(lower))?.[0] ?? null;
}

/** What the case was about, from the regulator's own words. Null when they do not say. */
export function enforcementSubject(input: SubjectInput): string | null {
  const { regulator, firm } = input;
  const raw = payload(input.raw);
  const field = (name: string) => (typeof raw[name] === "string" ? (raw[name] as string) : "");
  const summary = input.summary ?? "";
  const breachType = input.breachType ?? "";
  if (REGISTERS_WITHOUT_SUBJECT.includes(regulator)) return null;
  switch (regulator) {
    case "OCC": {
      const listed = Array.isArray(raw.SubjectMatters) && raw.SubjectMatters.length
        ? raw.SubjectMatters.map(String)
        : (summary.split("Subject matters:")[1]?.split(". Docket")[0].split(";") ?? []);
      return OCC_SUBJECTS.find(([label]) => listed.some((item) => item.toLowerCase().includes(label)))?.[1] ?? null;
    }
    case "ICO":
      return /freedom of information|foia/i.test(summary) ? null : "DATA_PROTECTION";
    case "CVM":
      return firstSubject(PORTUGUESE, without(field("processObject"), firm));
    case "FSS":
      return firstSubject(KOREAN, without(field("violationSummary"), firm));
    case "SPK":
      return firstSubject(TURKISH, without(field("aciklama") + " " + field("ihlal"), firm));
    case "CNBV":
      return firstSubject(SPANISH, without((field("conduct") || breachType).replace(/^\s*[A-Z]{2,8}\s*-\s*/, ""), firm));
    case "BaFin": {
      const text = without(summary + " " + field("title"), firm);
      const english = /\b(the|has|imposed)\b/.test(text) && !/\b(die|der|hat)\b/.test(text);
      return firstSubject(english ? ENGLISH : GERMAN, text);
    }
    case "FINRA":
      // Most summaries are only the letterhead, which names the rule book, not the breach.
      return /^\s*(financial industry regulatory authority|nasd)/i.test(summary) ? null : firstSubject(ENGLISH, without(summary, firm));
    case "SC": {
      const text = without(summary + " | " + breachType, firm);
      return firstSubject(ENGLISH, text) ?? firstSubject(MALAYSIAN, text);
    }
    case "CMA":
      return firstSubject(ENGLISH, without(summary, firm));
    default: {
      const text = without(summary + " | " + breachType, firm);
      return firstSubject(ENGLISH, regulator === "TWFSC" || regulator === "CIRO" ? text.replace(/\(listed company.*?\)/gi, "") : text);
    }
  }
}

/** The stored categories, plus a subject when they hold none and the source's words give one. */
export function withSubject(categories: string[], input: SubjectInput): string[] {
  if (categories.some(isThemeCategory)) return categories;
  const subject = enforcementSubject(input);
  return subject ? [...categories.filter((value) => value !== "OTHER"), subject] : categories;
}
