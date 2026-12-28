import { load } from "cheerio";
import { assessEntityName, unnamedParty, UNNAMED_PARTY_CATEGORY } from "./entityName.js";
import { buildEuFineRecord } from "./euFineHelpers.js";

/**
 * Portugal's register of serious offences: one table row per case, with the party (often
 * withheld), the offence, the decision and any court rulings. It replaced the news search, which
 * missed nearly all of these cases and often stalled.
 */
const clean = (value: string) => value.replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim();
const euros = (value: string) => Number(value.replace(/\./g, ""));
const money = (value: number) => "€" + value.toLocaleString("en-GB");

export type CmvmCourt = "none" | "confirmed" | "changed" | "open";
export interface CmvmCase {
  proceeding: string;
  /** Null when the CMVM withholds the name. */
  party: string | null;
  issue: string;
  date: string;
  /** Each fine, and whether paying it was suspended in full or in part. Empty for a reprimand. */
  fines: Array<{ euros: number; suspended: "no" | "part" | "full" }>;
  court: CmvmCourt;
  url: string | null;
}

const OFFENCES: Array<[RegExp, string, string]> = [
  [/Branqueamento/i, "breaching duties to prevent money laundering and terrorist financing", "AML"],
  [/Auditores/i, "breaching the duties of an auditor", "GOVERNANCE"],
  [/não Autorizada/i, "providing financial services without permission", "UNREGISTERED_ACTIVITY"],
  [/Difusão d[ae] Informação|Participações Qualificadas/i, "breaching duties to disclose information to the market", "DISCLOSURE"],
  [/Integridade/i, "breaching market integrity rules", "MARKET_ABUSE"],
  [/Intermediários Financeiros/i, "breaching the duties of a financial intermediary", "MARKETS_SUPERVISION"],
  [/Organismos de Investimento/i, "breaching the rules for investment funds", "MARKETS_SUPERVISION"],
];

/** What the courts left standing. Only a decision upheld in full, with nothing still open, is final. */
function courtOutcome(challenged: string, rulings: string, lastAppeal: string): CmvmCourt {
  if (!/^Sim\b/i.test(challenged)) return "none";
  // A court can uphold a fine and still suspend payment.
  if (/(?<!não )suspend/i.test(rulings)) return "changed";
  if (/parcialmente|alterando|reduzindo|anul|prescrit|revog|absolv/i.test(rulings)) return "changed";
  return /confirma/i.test(rulings) && /^Não\b/i.test(lastAppeal) ? "confirmed" : "open";
}

/** "Alpac SC" in the decision is "Alpac Capital – Sociedade de Capital de Risco, S.A." in the list of parties. */
function fullName(short: string, parties: string) {
  if (parties.includes(short)) return short;
  const first = short.split(/\s/)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return parties.match(new RegExp(`${first}\\b[^;]*?(?:S\\.A\\.|Lda\\.|SAD)`))?.[0] ?? short;
}

const GENERIC = /^(?:Arguid|Banco$|Bank$|Sociedade|Capital$|Tribunal|CMVM$|Sim$|Não$|Sra?$|Dra?$|SA$|SROC$|SAD$|SGOIC$)/;
const nameWords = (value: string) => new Set((value.match(/\p{Lu}[\p{L}\d]+/gu) ?? []).filter((word) => !GENERIC.test(word)));
/** How many of a party's own words a passage uses: "Rui Dois" shares two with "Rui Jorge Dois". */
const shared = (party: string, passage: string) => { const words = nameWords(passage); return [...nameWords(party)].filter((word) => words.has(word)).length; };

/** The passages of the rulings that clear somebody. */
const acquittals = (rulings: string) => [...rulings.matchAll(/absolv\w*([^\d]*)/gi)].map(([, after]) => after.replace(/\b(?:Sim|Não)\b.*$/, "")).join(" ");

/** Each sum, with anything said about it before the next one. */
const FINE = /€\s*(\d{1,3}(?:\.\d{3})*)([^€]*)/g;
const fine = (match: RegExpMatchArray) => ({ euros: euros(match[1]), suspended: !/suspens/i.test(match[2]) ? "no" as const : /parcial|%|em parte/i.test(match[2]) ? "part" as const : "full" as const });

/** Every case number on the register, including any that could not be read. */
export const cmvmProceedings = (html: string) => {
  const $ = load(html);
  return new Set($("tr").toArray().map((row) => clean($(row).children("td").first().text())).filter((value) => /^\d+\/\d{4}$/.test(value)));
};

export function parseCmvmRegister(html: string): CmvmCase[] {
  const $ = load(html);
  $("br, p, li, div").after(" ");
  const rows: Array<{ cells: string[]; url: string | null }> = [];
  const rulings: string[] = [], appeals: string[] = [];
  $("table").each((_, table) => {
    const tr = $(table).find("tr");
    if (!/Processo/i.test(tr.first().text()) || !/Agente/i.test(tr.first().text())) return;
    tr.slice(1).each((__, row) => {
      const td = $(row).children("td");
      const cells = td.toArray().map((cell) => clean($(cell).text()));
      if (cells.length === 7 && /^\d+\/\d{4}$/.test(cells[0])) {
        const href = td.eq(3).find("a[href]").attr("href") ?? "";
        const url = URL.canParse(href, "https://www.cmvm.pt") ? new URL(href, "https://www.cmvm.pt") : null;
        rows.push({ cells, url: url?.hostname === "www.cmvm.pt" && /GUID=[\da-f-]{36}$/i.test(url.search) ? url.href : null });
        rulings.push(cells[5]); appeals.push(cells[6]);
      } else if (rows.length) {
        // Later court rulings on the case above take rows of their own.
        rulings[rulings.length - 1] += " " + cells.join(" ");
      }
    });
  });

  return rows.flatMap(({ cells, url }, index): CmvmCase[] => {
    const [proceeding, agent, issue, decision, challenged] = cells;
    const day = decision.match(/(\d{1,2})\/(\d{2})\/(\d{4})/);
    if (!day || !issue || !/Coima|Admoesta/i.test(decision)) return [];
    const base = { proceeding, issue, date: `${day[3]}-${day[2]}-${day[1].padStart(2, "0")}`, url };
    const court = courtOutcome(challenged, rulings[index], appeals[index]);
    const sanction = decision.slice(decision.search(/Coima|Admoesta/i));
    const fines = [...sanction.matchAll(FINE)].map(fine);
    // A fine whose sum cannot be read must never pass for a reprimand.
    if (!fines.length && /Coima/i.test(sanction)) return [];
    if (/anonim|^\[/i.test(agent)) return /absolv/i.test(rulings[index]) ? [] : [{ ...base, party: null, fines, court }];

    // "Coimas: - Bank A: €1.000 (suspensa) - Person B: €2.000"
    const each = [...sanction.replace(/^Coimas?\s*:/i, "").replace(/Admoesta.*$/i, "").matchAll(/([^€:]*[^€:\s][^€:]*):\s*€\s*\d/g)];
    if (each.length) {
      const parties = each.map((match, n) => fullName((n ? match[1].replace(/^[\d.\s]*(?:\([^)]*\))?/, "") : match[1]).replace(/^[\s\-–]+/, "").trim(), agent));
      if (parties.length !== fines.length || parties.some((party) => !/^[\p{L}\d]/u.test(party))) return [];
      const passage = acquittals(rulings[index]);
      const isCleared = parties.map((party) => shared(party, passage) >= Math.min(2, nameWords(party).size));
      // A court cleared somebody the register does not name clearly: show none of them.
      if (/absolv/i.test(rulings[index]) && !isCleared.includes(true)) return [];
      // "Yes, by the defendant Bank B": the others accepted the decision. If nobody listed fits, it counts for all.
      const contests = parties.map((party) => shared(party, challenged) > 0);
      return parties.flatMap((party, n) => isCleared[n] ? [] : [{ ...base, party, fines: [fines[n]], court: contests.includes(true) && !contests[n] ? "none" as const : court }]);
    }
    return fines.length > 1 || /absolv/i.test(rulings[index]) ? [] : [{ ...base, party: agent, fines, court }];
  }).filter((item) => item.party === null || assessEntityName(item.party).ok);
}

/** A fine that is final and has to be paid. Anything else is told in words, without an amount. */
export const payable = (item: CmvmCase) =>
  item.fines.length === 1 && item.fines[0].suspended === "no" && (item.court === "none" || item.court === "confirmed") ? item.fines[0].euros : null;

export function describeCmvmCase(item: CmvmCase) {
  const who = item.party ?? "a party it did not name";
  const about = OFFENCES.filter(([pattern]) => pattern.test(item.issue)).map(([, words]) => words).join(" and ").replace(/ and breaching /g, " and ") || "breaching securities rules";
  if (!item.fines.length) return `The CMVM reprimanded ${who} for ${about} (case ${item.proceeding}).`;
  const one = item.fines[0];
  const suspended = { no: "", part: " Payment was partly suspended.", full: " Payment was suspended." };
  const sums = item.fines.length === 1
    ? `The CMVM fined ${who} ${money(one.euros)} for ${about} (case ${item.proceeding}).${suspended[one.suspended]}`
    : `The CMVM imposed fines of ${new Intl.ListFormat("en-GB").format(item.fines.map((entry) => money(entry.euros)))} on parties it did not name for ${about} (case ${item.proceeding}).${item.fines.some((entry) => entry.suspended !== "no") ? " Some or all of the payment was suspended." : ""}`;
  const court = { none: "", confirmed: " A court upheld the decision.", changed: " A court later changed the decision.", open: " The decision was challenged in court." };
  return sums + court[item.court];
}

export function buildCmvmRegisterRecords(cases: CmvmCase[], registerUrl: string) {
  return cases.map((item) => {
    const categories = [...new Set(OFFENCES.filter(([pattern]) => pattern.test(item.issue)).map(([, , code]) => code))];
    const about = describeCmvmCase(item);
    return buildEuFineRecord({
      regulator: "CMVM",
      regulatorFullName: "Comissão do Mercado de Valores Mobiliários",
      countryCode: "PT",
      countryName: "Portugal",
      firmIndividual: item.party ?? unnamedParty("CMVM").name,
      firmCategory: item.party === null ? UNNAMED_PARTY_CATEGORY : "Firm or Individual",
      amount: payable(item),
      currency: "EUR",
      dateIssued: item.date,
      breachType: `${item.fines.length ? "Fine" : "Reprimand"}: ${OFFENCES.find(([pattern]) => pattern.test(item.issue))?.[1] ?? "breaching securities rules"}`,
      breachCategories: categories.length ? categories : ["MARKETS_SUPERVISION"],
      summary: about,
      finalNoticeUrl: item.url ?? registerUrl,
      sourceUrl: registerUrl,
      // A case number can cover several parties. Its fine can change in court and its document can move, so neither is part of the identity.
      dedupeKey: `cmvm-register:${item.proceeding}:${(item.party ?? "unnamed").toLowerCase()}`,
      legacyAmountIdentity: null,
      identityFinalNoticeUrl: null,
      rawPayload: { ...item, register: "CMVM decisions register" },
    });
  });
}
