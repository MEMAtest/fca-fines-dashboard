import { firstSubject } from "./enforcementSubject.js";
import { ENGLISH, type SubjectRule } from "./enforcementSubjectRules.js";

/** Regulators whose notices state the reason in a way that was checked against real documents. */
export const READABLE_NOTICES = ["FCA", "FINRA", "SEBI", "FSCA"] as const;

/** The one action read from notices: the register page only says "Final Notice". */
export const NOTICE_ACTION = "LICENCE_REVOCATION";

/** How the FCA states its own aims. True of every notice, so it says nothing about the case. */
const STANDING_WORDS = /(consumer protection( and integrity)?|integrity( and consumer protection)?) (statutory |operational )?objectives?|appropriate degree of protection for consumers|risk to consumers[^.]*\./gi;

const NOTICE_ONLY: readonly SubjectRule[] = [
  ["MARKET_MANIPULATION", /artificial price|false or (misleading|deceptive) appearance/],
  ["ACCOUNTING", /(false|misstated|misleading)[^.]{0,80}financial statements|financial statements[^.]{0,160}(false|misstated|misleading)/],
];
const FALLBACK: readonly SubjectRule[] = [
  ["CONDUCT", /act(ed|ing)? with(out)? integrity|open and co-?operative|due skill, care and diligence|not a fit and proper/],
];
const REASONS: Partial<Record<string, RegExp>> = {
  FCA: /SUMMARY OF (?:THE )?REASONS|REASONS FOR (?:THE )?(?:ACTION|PROPOSED ACTION|DECISION)/,
  FINRA: /facts and violative conduct|\boverview\b/i,
};

export interface NoticeReading {
  subject: string | null;
  /** An action the notice states that the register page leaves out. */
  action: string | null;
}

/** The subject that clearly dominates a long order, or null when none does. */
function dominant(text: string): string | null {
  const counts = new Map<string, number>();
  for (const [code, pattern] of ENGLISH) {
    const hits = text.match(new RegExp(pattern.source, "gi"))?.length ?? 0;
    counts.set(code, (counts.get(code) ?? 0) + hits);
  }
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  return first[1] >= 3 && first[1] >= 1.5 * second[1] ? first[0] : null;
}

/** Read what a case was about from the text of the official notice. */
export function noticeSubject(regulator: string, firm: string, text: string): NoticeReading {
  const nothing: NoticeReading = { subject: null, action: null };
  let clean = text.replace(/\s+/g, " ").trim();
  if (firm.length > 3) clean = clean.replaceAll(firm, " ");
  if (clean.length < 400) return nothing;
  if (regulator === "SEBI") return { subject: dominant(clean), action: null };
  if (regulator === "FSCA") return { subject: firstSubject([...NOTICE_ONLY, ...ENGLISH.filter(([code]) => code !== "CONDUCT")], clean), action: null };
  const start = REASONS[regulator]?.exec(clean);
  if (!start) return /competition act 1998/i.test(clean.slice(0, 20_000)) ? { subject: "COMPETITION", action: null } : nothing;
  const reasons = clean.slice(start.index + start[0].length).replace(STANDING_WORDS, " ").slice(0, regulator === "FCA" ? 1800 : 2500);
  if (regulator === "FCA") {
    const cancelled = /(hereby|decided to|has) cancel(s|led)?\b[^.]{0,200}(permission|registration|authorisation)/i.test(clean.slice(0, start.index));
    if (cancelled) {
      const laundering = /fail(ed|ing|s) to comply with[^.]{0,120}money laundering/i.test(reasons);
      return { subject: laundering ? "AML" : "LICENSING", action: NOTICE_ACTION };
    }
  }
  return { subject: firstSubject([...NOTICE_ONLY, ...ENGLISH, ...FALLBACK], reasons), action: null };
}
