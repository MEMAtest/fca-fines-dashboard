import { extractAmountFromText } from "./amountText.js";

const EURO = { currency: "EUR", symbols: ["€"], keywords: ["sanction pécuniaire", "amende", "sanction", "pénalité"] };

/** Sentences describing what someone proposed or asked for, not what was imposed. */
const PROPOSAL_RE = /(?<![\p{L}])(?:propos(?:é|ée|e|er|ition)|requis|requiert|requérant|demand(?:é|ée|e)|rapporteur|représentant du collège|conclu(?:t|ent|ait)? à)(?![\p{L}])/iu;

function euro(snippet: string) {
  return extractAmountFromText(snippet, EURO).amount;
}

const WORDS: Record<string, number> = { un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };

/** "une sanction pécuniaire de 1,5 million d'euros", "d'un million d'euros", "de sept cent mille (700 000) euros". */
function ruledAmount(ruling: string): number | null {
  const said = ruling.match(/sanction (?:pécuniaire|financière)\s+(?:d['’]un montant )?(?:de |d['’])([^;]{1,90}?(?:euros?|€)(?:\s*\([^)]*\))?)/i)?.[1];
  if (!said) return null;
  // "(dont 1 000 000 euros avec sursis)" is part of the sum, not the sum.
  const whole = said.replace(/\s*\(dont\b.*$/i, "");
  // "1 500 000", also in brackets after the words, says it in full.
  const full = new Set([...whole.matchAll(/\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?!\d)/g)].map((match) => Number(match[0].replace(/\D/g, ""))));
  if (full.size === 1 && !/\d\s*millions?/i.test(whole)) return [...full][0];
  // Otherwise only a plain "2,5 millions d'euros". "Un million cinq cent mille" is left out, not cut short.
  const plain = whole.match(/^(?:(un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)|(?:[\p{L}-]+\s+\()?(\d{1,3}(?:,\d+)?)\)?)(?:\s*\([^)]*\))?\s+millions?\s+d['’]euros/iu);
  if (!plain) return null;
  return Math.round((plain[1] ? WORDS[plain[1].toLowerCase()] : Number(plain[2].replace(",", "."))) * 1_000_000);
}

/**
 * The amount IMPOSED by the ACPR Commission des sanctions.
 *
 * Decisions quote the sanction several times: the heading ("Blâme et sanction
 * pécuniaire de 1,3 million d'euros"), the reasoning ("justifient le prononcé
 * d'un blâme et d'une sanction pécuniaire de ..."), the operative article
 * ("DÉCIDE : Article 1er - Il est prononcé ... une sanction pécuniaire de ...")
 * and, earlier, the rapporteur's PROPOSAL ("Mme X a proposé à la Commission de
 * prononcer ... une sanction pécuniaire de 1,5 million d'euros"). Only the first
 * three count. With none of those clauses present, the generic parser runs on
 * the text with every proposal sentence removed.
 */
export function extractAcprSanctionAmount(text: string): number | null {
  const normalized = text.replace(/\s+/g, " ");
  // The ruling itself comes last, after "DÉCIDE :". What it orders is the answer, including nothing:
  // some decisions clear the party, drop the case or put it off, and quote plenty of other sums.
  const ruling = normalized.split(/D\s?É\s?CIDE\s*:/).slice(1).pop();
  if (ruling && /^\s*(?:A\s?R\s?T\s?I\s?C\s?L\s?E|Article)\s*1/i.test(ruling)) return ruledAmount(ruling);
  const amount = "((?:\\d[\\d\\s.,]*\\d|\\d)\\s*(?:million|millions|milliard|milliards|mille)?\\s*(?:d['’]\\s?euros?|euros?|€))";

  const operative = new RegExp(`(?:il est prononcé|est prononcée|inflige)[^.]{0,200}?sanction pécuniaire\\s+(?:de|d['’]un montant de)\\s+${amount}`, "i");
  const reasoning = new RegExp(`(?:justifient?|justifie)\\s+le\\s+prononcé[^.]{0,200}?sanction pécuniaire\\s+(?:de|d['’]un montant de)\\s+${amount}`, "i");
  const heading = new RegExp(`(?:blâme|avertissement|interdiction[^.]{0,60}?)?\\s*(?:et\\s+)?sanction pécuniaire\\s+de\\s+${amount}[^.]{0,80}?(?:Publication|Audience)`, "i");

  for (const pattern of [operative, reasoning, heading]) {
    const match = normalized.match(pattern);
    if (match) {
      const value = euro(match[1]);
      if (value !== null) return value;
    }
  }

  const imposedOnly = normalized
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !PROPOSAL_RE.test(sentence))
    .join(" ");
  return extractAmountFromText(imposedOnly, EURO).amount;
}
