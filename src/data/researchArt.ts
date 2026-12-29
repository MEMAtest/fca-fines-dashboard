/**
 * The RegActions Research illustrations (public/research-art) and which one goes with which article.
 * The art is conceptual: it never carries figures or claims, and headlines sit beside it as real text.
 */
export interface ResearchArt {
  file: string;
  width: number;
  height: number;
  alt: string;
}

const art = (name: string, width: number, height: number, alt: string): ResearchArt => ({ file: `/research-art/${name}.webp`, width, height, alt });

export const RESEARCH_ART = {
  anatomy: art("anatomy-of-enforcement", 1064, 332, "Layered papers and folders under a wax seal"),
  dueDiligence: art("customer-due-diligence", 542, 350, "Stacked layers of a customer file"),
  ownership: art("beneficial-ownership", 542, 350, "Branching blocks showing layers of ownership"),
  sanctions: art("sanctions-screening", 540, 350, "Payment streams passing through screens, one stopped"),
  monitoring: art("transaction-monitoring", 542, 350, "Woven payment paths with one picked out"),
  suspicious: art("suspicious-activity", 542, 350, "Streams of activity gathering into a report"),
  riskBased: art("risk-based-approach", 540, 350, "Checkpoints on rising terraces"),
  investigations: art("regulatory-investigations", 542, 350, "Case files and linked evidence"),
  controls: art("control-failures", 542, 350, "Layered control plates with a gap"),
  board: art("board-accountability", 540, 350, "A central seat linked to a ring of others"),
  remediation: art("remediation", 542, 350, "Steps along a path, each one checked off"),
  consumers: art("consumer-outcomes", 542, 350, "Paths through two panes towards different outcomes"),
  payments: art("cross-border-payments", 540, 350, "Payment routes across a map of the world"),
  amlControls: art("aml-controls", 309, 182, "Flows filtered through a row of screens"),
  globalRisk: art("global-risk", 296, 182, "A contoured globe circled by connections"),
  governance: art("governance-overlap", 295, 182, "Overlapping circles of responsibility"),
  money: art("money-flows", 300, 182, "Branching paths that follow money"),
  penalties: art("penalty-trends", 304, 182, "Columns and a rising line"),
} as const;

export type ArtKey = keyof typeof RESEARCH_ART;

/** Where the subject is clear from the article's address. First match wins. */
const BY_SUBJECT: Array<[RegExp, ArtKey[]]> = [
  [/law-vs-practice/, ["governance", "controls"]],
  [/thresholds-by-country/, ["globalRisk", "payments"]],
  [/how-to-use-regactions/, ["board", "riskBased"]],
  [/state-of-global-aml/, ["globalRisk", "amlControls"]],
  [/board-guide/, ["board", "amlControls"]],
  [/kyc/, ["dueDiligence", "ownership"]],
  [/payments?-(?:firm|service)/, ["payments", "monitoring"]],
  [/aml|money-laundering/, ["amlControls", "monitoring"]],
  [/sanctions/, ["sanctions", "payments"]],
  [/consumer-protection/, ["consumers", "riskBased"]],
  [/consumer-duty|wealth/, ["consumers", "governance"]],
  [/senior-managers|individuals/, ["board", "governance"]],
  [/market-abuse/, ["monitoring", "investigations"]],
  [/cyber|dora/, ["controls", "riskBased"]],
  [/crypto/, ["money", "ownership"]],
  [/banks/, ["controls", "penalties"]],
  [/insurance/, ["riskBased", "penalties"]],
  [/final-notices/, ["investigations", "suspicious"]],
  [/database/, ["suspicious", "investigations"]],
  [/state-of-global/, ["globalRisk", "payments"]],
  [/-vs-/, ["globalRisk", "governance"]],
  [/biggest|fines-2025|trends|outlook/, ["penalties", "money"]],
];

const POOLS: Record<"penalties" | "guides" | "roundups" | "general", ArtKey[]> = {
  penalties: ["penalties", "money", "investigations", "remediation", "controls", "board"],
  guides: ["globalRisk", "payments", "investigations", "governance", "ownership", "riskBased", "dueDiligence", "controls"],
  roundups: ["payments", "globalRisk", "money", "suspicious", "monitoring", "investigations", "remediation"],
  general: ["investigations", "controls", "remediation", "riskBased", "governance", "money", "suspicious"],
};

const hash = (text: string) => [...text].reduce((total, letter) => (total * 31 + letter.charCodeAt(0)) >>> 0, 7);

/** Every picture that suits the article, best first. The wide lead picture is kept for the lead. */
function candidates(slug: string): ArtKey[] {
  const subject = BY_SUBJECT.find(([pattern]) => pattern.test(slug))?.[1] ?? [];
  const pool = /enforcement-guide$/.test(slug) ? POOLS.guides
    : /^fca-fines-/.test(slug) ? POOLS.penalties
      : /roundup|weekly|spotlight/.test(slug) ? POOLS.roundups
        : POOLS.general;
  const start = hash(slug) % pool.length;
  const all = (Object.keys(RESEARCH_ART) as ArtKey[]).filter((key) => key !== "anatomy");
  return [...new Set([...subject, ...pool.slice(start), ...pool.slice(0, start), ...all])];
}

export const artKeyFor = (slug: string): ArtKey => candidates(slug)[0];

/** For the top of an article page: only pictures sharp enough to run the width of the column. */
export const heroArtFor = (slug: string): ResearchArt => RESEARCH_ART[candidates(slug).find((key) => RESEARCH_ART[key].width >= 500)!];

/** For a few cards on one page: sharp pictures, none repeated and none already on the page. */
export function cardArtFor(slugs: string[], onPage: ResearchArt[]): ResearchArt[] {
  const used = new Set(onPage.map((picture) => picture.file));
  return slugs.map((slug) => {
    const sharp = candidates(slug).map((key) => RESEARCH_ART[key]).filter((picture) => picture.width >= 500);
    const picture = sharp.find(({ file }) => !used.has(file)) ?? sharp[0]!;
    used.add(picture.file);
    return picture;
  });
}

/** How far apart two showings of one picture must be: covers neighbours beside and, in the grid, below. */
export const ART_SPACING = 5;

/** One picture per article, in order, with none repeated close by. */
export function artForList(slugs: string[]): ResearchArt[] {
  const used: ArtKey[] = [];
  for (const slug of slugs) {
    const recent = new Set(used.slice(-ART_SPACING));
    used.push(candidates(slug).find((key) => !recent.has(key))!);
  }
  return used.map((key) => RESEARCH_ART[key]);
}
