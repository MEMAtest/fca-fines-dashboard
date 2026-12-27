/**
 * One sum owed by several parties is counted once, and money returned to customers is not a fine.
 * Used by the OCC and OSC scrapers (so re-ingest stores the same values) and by the corrections
 * script (so rows already stored are brought into line).
 */
export const SHARED_MARKER = "counted once";
export const RESTITUTION_MARKER = "Restitution to customers";

export interface Share { amount: number | null; note: string | null }

/**
 * OCC consent orders that assess ONE civil money penalty on several parties. Decided by reading
 * each order, never by equal amounts: separate orders with the same figure (Citibank AA-EC-14-101
 * and JPMorgan AA-EC-14-100) are not listed. `carrier` keeps the amount.
 */
export const OCC_JOINT_ORDERS: Array<{ docket: string; amount: number; carrier: string; evidenceUrl: string; quote: string; note?: string }> = [
  { docket: "AA-ENF-2024-78", amount: 450_000_000, carrier: "TD Bank, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/eaAA-ENF-2024-78.pdf", quote: "TD Bank, N.A. and TD Bank USA, N.A. (collectively \"Bank\") ... The Bank shall make payment of a civil money penalty in the total amount of four hundred fifty million dollars ($450,000,000.00)" },
  { docket: "AA-EC-2013-109", amount: 350_000_000, carrier: "JPMorgan Chase Bank, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2014-001.pdf", quote: "JPMorgan Chase Bank, N.A., JPMorgan Bank and Trust Company, N.A., Chase Bank USA, N.A. (collectively referred to as \"Bank\") ... civil money penalty in the total amount of three hundred and fifty million dollars ($350,000,000)" },
  { docket: "AA-EC-20-51", amount: 80_000_000, carrier: "Capital One, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2020-036.pdf", quote: "Capital One, N.A., and Capital One Bank (USA), N.A. (collectively, the \"Bank\") ... civil money penalty in the total amount of eighty million dollars ($80,000,000)" },
  { docket: "AA-EC-13-46", amount: 60_000_000, carrier: "JPMorgan Chase Bank, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2013-141.pdf", quote: "The Bank shall jointly and severally make payment of a civil money penalty in the total amount of sixty million dollars ($60,000,000)" },
  { docket: "AA-EC-20-66", amount: 60_000_000, carrier: "Morgan Stanley Bank, N.A.", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2020-058.pdf", quote: "Morgan Stanley Bank, N.A. and Morgan Stanley Private Bank N.A. (collectively, \"the Bank\") ... civil money penalty in the total amount of sixty million dollars ($60,000,000)" },
  { docket: "AA-EC-2014-6", amount: 25_000_000, carrier: "Bank of America, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2014-028.pdf", quote: "The Bank shall jointly and severally make payment of a civil money penalty in the total amount of twenty-five million dollars ($25,000,000)" },
  { docket: "AA-EC-2014-71", amount: 4_000_000, carrier: "Capital One, National Association", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2014-144.pdf", quote: "Capital One, N.A., Capital One Bank (U.S.A.), N.A. ... The Bank shall make payment of a civil money penalty in the total amount of four million dollars ($4,000,000)" },
  { docket: "AA-EC-2004-84", amount: 5_000_000, carrier: "Whitney National Bank", evidenceUrl: "https://occ.gov/static/enforcement-actions/ea2005-12.pdf", quote: "Chicago Title is hereby assessed a civil money penalty in the amount of five million dollars ($5,000,000)", note: "The order assesses this sum on Chicago Title Insurance Company, settlement agent for the three named banks, not on the banks." },
];

export interface OccShareInput { typeCode: string | null | undefined; docket: string | null | undefined; institution: string; amount: number | null }

export function occShare(row: OccShareInput): Share {
  if (row.typeCode === "REST") {
    const paid = row.amount ? `${RESTITUTION_MARKER}: USD ${row.amount.toLocaleString("en-US")}.` : null;
    return { amount: null, note: paid };
  }
  const order = OCC_JOINT_ORDERS.find((item) => item.docket === row.docket && item.amount === row.amount);
  if (!order) return { amount: row.amount, note: null };
  const carrier = order.carrier.toLowerCase() === row.institution.trim().toLowerCase();
  const note = [
    `One order (docket ${order.docket}) for USD ${order.amount.toLocaleString("en-US")} names several parties; it is ${SHARED_MARKER}, on the ${order.carrier} entry.`,
    order.note,
  ].filter(Boolean).join(" ");
  return { amount: carrier ? row.amount : null, note };
}

/** OSC orders read to split the list's "jointly" figure: only `countable` of it is a penalty. */
export const OSC_VERIFIED_JOINT: Array<{ proceeding: string; joint: number; countable: number; evidenceUrl: string; quote: string }> = [
  { proceeding: "new-life-capital-corp-re", joint: 22_166_363.32, countable: 0, evidenceUrl: "https://www.capitalmarketstribunal.ca/en/proceedings/new-life-capital-corp-re/order-matter-l-jeffrey-pogachar-et-al-0", quote: "the Individual Respondents shall disgorge to the Commission the sum of $21,908,607 on a joint and several basis ... costs ... $257,756.32 on a joint and several basis" },
  { proceeding: "new-life-capital-corp-re", joint: 22_508_784.5, countable: 0, evidenceUrl: "https://www.capitalmarketstribunal.ca/en/proceedings/new-life-capital-corp-re/order-matter-l-jeffrey-pogachar-et-al-0", quote: "paid jointly and severally with, and not in addition to, the disgorgement funds that are the subject of the Corporate Respondents' Disgorgement Order" },
  { proceeding: "sabourin-re", joint: 29_230_000, countable: 1_200_000, evidenceUrl: "https://www.capitalmarketstribunal.ca/sites/default/files/pdfs/proceedings/rad_20100604_sabourinp_0.pdf", quote: "Sabourin and the Corporate Respondents shall jointly and severally disgorge ... $27,900,000 ... pay ... on a joint and several basis, an administrative penalty of $1,200,000 ... costs ... $130,000" },
];

export interface OscShareInput { firm: string; proceeding: string; individual: number | null; joint: number | null }

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * Each party keeps its own individual sum. A joint sum is added to ONE party of the group (same
 * proceeding and same joint figure; first by name), so it is counted once.
 */
export function oscShares<T extends OscShareInput>(entries: T[]): Map<T, Share> {
  const groupKey = (entry: T) => `${entry.proceeding}|${entry.joint}`;
  const carriers = new Map<string, T>();
  const sizes = new Map<string, Set<string>>();
  for (const entry of entries) {
    if (!entry.joint) continue;
    const key = groupKey(entry);
    const current = carriers.get(key);
    if (!current || entry.firm.toLowerCase() < current.firm.toLowerCase()) carriers.set(key, entry);
    sizes.set(key, (sizes.get(key) ?? new Set()).add(entry.firm.toLowerCase()));
  }
  return new Map(entries.map((entry) => {
    const individual = entry.individual ?? 0;
    if (!entry.joint) return [entry, { amount: individual || null, note: null }];
    const verified = OSC_VERIFIED_JOINT.find((item) => entry.proceeding.endsWith(`/${item.proceeding}`) && item.joint === entry.joint);
    const counted = verified ? verified.countable : entry.joint;
    const carrier = carriers.get(groupKey(entry))!;
    const isCarrier = carrier.firm.toLowerCase() === entry.firm.toLowerCase();
    const amount = cents(individual + (isCarrier ? counted : 0)) || null;
    const shared = sizes.get(groupKey(entry))!.size > 1;
    const notes: string[] = [];
    if (shared) notes.push(`The joint figure is shared by several respondents and is ${SHARED_MARKER}, on the ${carrier.firm} entry.`);
    if (verified) notes.push(`Disgorgement and costs in the joint figure are not counted as a fine.`);
    return [entry, { amount, note: notes.join(" ") || null }];
  }));
}

/** Adds the note once; a summary already carrying it is returned unchanged. */
export function withNote(summary: string, note: string | null): string {
  if (!note) return summary;
  const base = summary.replace(/\.?\s*Amount \$[\d,]+(\.\d+)?/, "");
  return base.includes(note) ? base : `${base.replace(/\.?\s*$/, ".")} ${note}`;
}
