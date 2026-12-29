/**
 * The sanctions table in a Korean FSS notice ("3. 제재조치내용"), read from lines in printed order (lib/pdfRows.ts).
 * A row's label (institution, executives, staff…) is printed level with the middle of its row, so a row reaches as
 * many lines below its label as above it.
 */
import { koreanWonSums } from "./koreanWon.js";

export interface FssSanctionTable { institution: string | null; executives: string | null; staff: string | null }

const LABELS: Array<[keyof FssSanctionTable, RegExp]> = [
  ["institution", /^(?:기\s*관|(?:개인)?\s*보험\s*대리점)(?=\s|$)/],
  ["executives", /^임\s*원(?:\s*\(\d+명\))?(?=\s|$)/],
  ["staff", /^(?:임\s*직\s*원|직\s*원(?:\s*등)?|보험\s*설계사)(?:\s*\(\d+명\))?(?=\s|$)/],
];
const labelOf = (line: string) => {
  for (const [part, pattern] of LABELS) {
    const label = line.match(pattern)?.[0];
    if (label) return { part, rest: line.slice(label.length).trim() };
  }
  return null;
};

export function readFssSanctionTable(section: string): FssSanctionTable {
  const lines = section.split("\n").map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line && !/^3\s*[.]\s*(?:제재\s*)?조치\s*내용/.test(line) && !/^(?:제재\s*)?대상(?:자)?\s+(?:제재\s*)?(?:조치)?\s*내\s*용$/.test(line) && !/^-\s*\d+\s*-$/.test(line));
  const table: FssSanctionTable = { institution: null, executives: null, staff: null };
  let start = 0;
  while (start < lines.length) {
    const at = lines.findIndex((line, index) => index >= start && labelOf(line));
    if (at < 0) break;
    const { part, rest } = labelOf(lines[at]!)!;
    let end = at + (at - start);
    const next = lines.findIndex((line, index) => index > at && labelOf(line));
    if (next < 0) end = lines.length - 1;
    else if (end >= next) end = next - 1;
    const text = [...lines.slice(start, at), rest, ...lines.slice(at + 1, end + 1)].join(" ").replace(/\s+/g, " ").trim();
    if (text && text !== "-") table[part] = table[part] ? `${table[part]} ${text}` : text;
    start = end + 1;
  }
  return table;
}

const FINE = /과태료|과징금/;
/** Fines and surcharges in a row's text. Waived ones, and ones only recommended to another authority, are not counted. */
export function fssFines(text: string | null): { sum: number | null; unread: boolean } {
  if (!text || !FINE.test(text)) return { sum: null, unread: false };
  const imposed = [...text.matchAll(/(?:과태료|과징금)([\s\S]*?)(?=과태료|과징금|$)/g)].map(([, after]) => after!)
    .filter((after) => !/^\s*\(?\s*(?:부과)?\s*면제|건의/.test(after));
  if (imposed.length === 0) return { sum: null, unread: false };
  const sums = imposed.map((after) => koreanWonSums(after)[0]);
  if (sums.some((sum) => !sum)) return { sum: null, unread: true };
  return { sum: sums.reduce<number>((total, sum) => total + sum!, 0), unread: false };
}

const FIRM_ACTIONS: Array<[RegExp, string]> = [
  [/(?:등록|인가|허가)\s*취소/, "licence cancelled"],
  [/업무\s*(?:의\s*)?(?:전부|일부)?\s*정지/, "business suspended"],
  [/기관\s*경고/, "a formal warning to the firm"],
  [/기관\s*주의/, "a formal caution to the firm"],
  [/시정\s*명령/, "an order to put things right"],
  [/경영\s*유의|개선\s*사항|자율\s*처리/, "an instruction to improve"],
];
/** What a notice with no fine on the firm came to, in the words describeFineAmount (src/utils/fineAmountLabel.ts) reads. */
export function fssOutcomeWithoutFine(table: FssSanctionTable): string {
  const said = (what: string) => `Outcome in the regulator's record: ${what}.`;
  const firm = (table.institution ?? "").replace(/조치\s*생략\s*\([^)]*\)/g, "");
  const action = FIRM_ACTIONS.find(([pattern]) => pattern.test(firm))?.[1];
  if (action) return said(action);
  const people = [table.executives, table.staff].filter(Boolean).join(" ").replace(/해당\s*사항\s*없음|해당\s*없음/g, "").replace(/[-\s]/g, "");
  return said(people ? "action against staff, not against the firm" : "no penalty on the firm");
}
