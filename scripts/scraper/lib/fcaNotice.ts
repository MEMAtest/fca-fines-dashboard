/**
 * What an FCA final notice does, from its own first section ("1. ACTION ... the Authority hereby ...").
 * The FCA's list gives only the name and a line of description, so fines and bans were stored with neither.
 */
import type { UKEnforcementSeedRecord } from "../data/ukEnforcementSeed.js";
import { extractPdfTextFromUrl, normalizeWhitespace } from "./euFineHelpers.js";

export interface FcaNoticeAction { amount: number | null; outcome: string | null }

export function readFcaNotice(text: string): FcaNoticeAction {
  const plain = normalizeWhitespace(text);
  const at = plain.search(/\b(?:ACTION|DECISION|SUMMARY OF DECISION)\b/);
  const action = at >= 0 ? plain.slice(at, at + 1500) : plain.slice(0, 3500);
  // "The Authority would have imposed a financial penalty of ..." is a fine nobody has to pay.
  const imposed = action.match(/\b(?:hereby|has decided to)\b[^£]{0,40}?\bimposes?\b[^£]{0,260}?\bfinancial penalty of £ ?(\d{1,3}(?:,\d{3})+|\d+)/i);
  const amount = imposed && !/\bwould (?:otherwise )?have\b|\bwere it not\b|\bhad it not\b/i.test(imposed[0]) ? Number(imposed[1].replace(/,/g, "")) : null;
  const censured = /\bpublic censure\b|\bpublishes? a statement\b|\bcensures\b/i.test(action);
  const barred = /\bprohibiting [A-Z]|\bprohibiting (?:him|her)\b|\bprohibition order\b/.test(action);
  const outcome = barred ? `${censured ? "censured and " : ""}barred (from regulated financial services work)`
    : censured ? "censured"
      : /\bto (?:annul|vary) the Authority.s decision to cancel\b/i.test(action) && /\brefus/i.test(action) ? "licence cancelled (the FCA refused to undo it)"
      : /\brefus(?:e|ed|es|al)\b/i.test(action) && /\bapplication\b/i.test(action) ? "application refused"
        : /\bcancel(?:s|led|lation)?\b.{0,200}\b(?:permission|registration|authorisation)\b/i.test(action) ? "licence cancelled (the FCA ended its permission)"
          : null;
  return { amount, outcome };
}

const RECENT_DAYS = 90;

/** Opens each recent final notice stored without a sum. One that cannot be opened stays as it was. */
export async function withFcaNotices(
  records: UKEnforcementSeedRecord[],
  read: (url: string) => Promise<string> = extractPdfTextFromUrl,
  today = new Date(),
  pauseMs = 700,
): Promise<UKEnforcementSeedRecord[]> {
  const since = new Date(today.getTime() - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const opened = new Map<string, FcaNoticeAction | null>();
  const out: UKEnforcementSeedRecord[] = [];
  for (const record of records) {
    const url = record.noticeUrl;
    if (record.amount !== null || record.dateIssued < since || !/\/final-notices\/[^/]+\.pdf$/i.test(url) || / Outcome in /.test(record.summary)) {
      out.push(record);
      continue;
    }
    if (!opened.has(url)) {
      try {
        opened.set(url, readFcaNotice(await read(url)));
      } catch (error) {
        console.warn(`FCA: notice not read: ${url} (${error instanceof Error ? error.message : error})`);
        opened.set(url, null);
      }
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
    const said = opened.get(url);
    out.push({
      ...record,
      amount: said?.amount ?? null,
      summary: said && said.amount === null && said.outcome ? `${record.summary} Outcome in the FCA's notice: ${said.outcome}.` : record.summary,
    });
  }
  return out;
}
