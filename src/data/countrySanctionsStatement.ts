/**
 * One plain, definite sanctions statement per country, used everywhere the
 * site talks about sanctions (decision text, FAQ, prerendered body, rail).
 *
 * Three parts, each said once:
 *   headline  - is the country itself under UN, UK, EU or US sanctions, and from whom
 *   screening - the one standing reminder to screen named people and companies
 *   domestic  - the country's own sanctions laws, only where we hold a sourced entry
 */
import type { CountrySanctions, SanctionsImposer, SanctionsProgram, SanctionsTier } from "./sanctionsStatus.js";
import { SANCTIONS_APPROVED_SNAPSHOT } from "./sanctionsApprovedData.js";
import { SANCTIONS_CATALOGUE_REVIEWED_AS_OF } from "./sanctionsRegimeCandidates.js";
import { REGIONAL_LIMITS } from "./occupiedRegions.js";
import { getDomesticSanctionsRegime, type DomesticSanctionsRegime } from "./domesticSanctionsRegimes.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function sanctionsCheckedLabel(iso: string): string {
  const [y, m, d] = iso.split("T")[0].split("-");
  const mon = m ? MONTHS[Number(m) - 1] : undefined;
  if (d && mon) return `${Number(d)} ${mon} ${y}`;
  if (mon) return `${mon} ${y}`;
  return y;
}

const IMPOSER_ORDER: SanctionsImposer[] = ["OFAC", "UK", "EU", "UN"];
const IMPOSER_LABEL: Record<SanctionsImposer, string> = { OFAC: "US", UK: "UK", EU: "EU", UN: "UN" };
const TIER_ORDER: SanctionsTier[] = ["comprehensive", "sectoral", "targeted"];

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

type ApprovedProgramme = SanctionsProgram & { measures?: readonly string[]; legalInstrumentId?: string };

/**
 * Programmes whose official text we read on 1 January 2027: every sector-wide ban is on
 * arms, military help or equipment for internal repression. The data's wider measure
 * names (export, finance, services) are those same bans. Pinned to the version read,
 * so an amended instrument goes back to "sectoral sanctions" until somebody reads it.
 */
const READ_AS_ARMS_EMBARGO: ReadonlySet<string> = new Set([
  "13.09.2024 consolidated basic legal act - (EC) No 1412/2006", // Lebanon, EU
  "19.02.2026 consolidated basic legal act - (EC) No 314/2004", // Zimbabwe, EU
  "Zimbabwe (Sanctions) (EU Exit) Regulations 2019", // UK
]);

/** The approved data lists each programme's measures; the UK's China embargo is filed with its ancillary trade controls. */
function isArmsEmbargo(programme: ApprovedProgramme): boolean {
  return READ_AS_ARMS_EMBARGO.has(programme.legalInstrumentId ?? "")
    || /arms embargo on/i.test(programme.program)
    || Boolean(programme.measures?.length && programme.measures.every((measure) => measure === "arms-embargo"));
}

/**
 * A rule that only stops old claims being paid: contracts that UN sanctions of the
 * early 1990s had blocked. The catalogue files it as "sectoral", but it restricts no
 * business today, so it is never what puts a country under sanctions.
 */
export const isOldClaimsClause = (programme: Pick<SanctionsProgram, "program">): boolean =>
  /satisfying of certain claims/i.test(programme.program);

/** True when the only country measures on record are old claims rules. */
export function isOldClaimsOnly(sanctions?: Pick<CountrySanctions, "programs">): boolean {
  const programs = sanctions?.programs ?? [];
  return programs.length > 0 && programs.every(isOldClaimsClause);
}

/** True when every sector-wide programme is an arms embargo. Named-party lists may sit beside it. */
export function isArmsEmbargoOnly(sanctions?: Pick<CountrySanctions, "programs">): boolean {
  const programs = sanctions?.programs ?? [];
  const sectoral = programs.filter((p) => p.tier === "sectoral" && !isOldClaimsClause(p));
  return sectoral.length > 0 && sectoral.every(isArmsEmbargo) && !programs.some((p) => p.tier === "comprehensive");
}

/** Where a country sits wherever sanctions are listed, filtered or mapped. */
export type SanctionsGroup = SanctionsTier | "arms-embargo" | "none";

/**
 * The group for lists, filters, the map and downloads. It follows the statement on
 * the country's page, so a list never says more than the page does: an arms embargo
 * is its own group, and an old claims rule is not sanctions at all.
 */
export function sanctionsGroup(sanctions?: Pick<CountrySanctions, "programs">): SanctionsGroup {
  const programs = (sanctions?.programs ?? []).filter((programme) => !isOldClaimsClause(programme));
  const top = TIER_ORDER.find((tier) => programs.some((programme) => programme.tier === tier));
  if (!top) return "none";
  return top === "sectoral" && isArmsEmbargoOnly({ programs }) ? "arms-embargo" : top;
}

const GROUP_LABEL: Record<SanctionsGroup, string> = {
  comprehensive: "Comprehensive",
  sectoral: "Sectoral",
  "arms-embargo": "Arms embargo",
  targeted: "Targeted",
  none: "No country sanctions",
};

/** The group in words, for a table cell or a download. */
export function sanctionsGroupLabel(sanctions?: Pick<CountrySanctions, "programs">): string {
  const group = sanctionsGroup(sanctions);
  return group === "none" && isOldClaimsOnly(sanctions) ? "No country sanctions (old claims rule only)" : GROUP_LABEL[group];
}

export interface SanctionsStatementInput {
  name: string;
  iso2: string;
  sanctions?: CountrySanctions;
  coverageComplete: boolean;
}

export interface SanctionsStatement {
  state: "none" | "comprehensive" | "sectoral" | "targeted" | "incomplete";
  /** Part a: sanctions ON the country. */
  headline: string;
  /** Part b: the single screening reminder. */
  screening: string;
  /** Part c: the country's own regime, or null when we hold no entry. */
  domestic: string | null;
  domesticRegime: DomesticSanctionsRegime | undefined;
  /** The headline without the country name, e.g. "not under UN, UK, EU or US country sanctions". */
  predicate: string;
  /** Short value for compact tiles. */
  short: string;
  /** True when only part of the country is restricted, so "none" must never stand alone. */
  regional?: boolean;
  /** True when the strictest measure is an arms embargo, not sector-wide sanctions. */
  armsEmbargoOnly?: boolean;
  /** True when the only measure on record bars settling old claims. The state is then "none". */
  oldClaimsOnly?: boolean;
  /** Who imposes it, e.g. "US, UK and EU"; empty when none. */
  imposers: string;
}

export const SCREENING_LINE =
  "Screening individual people and companies against sanctions lists is still required.";

export function buildSanctionsStatement(input: SanctionsStatementInput): SanctionsStatement {
  const { name, iso2, sanctions, coverageComplete } = input;
  const regime = getDomesticSanctionsRegime(iso2);
  const domestic = regime
    ? `${name}'s own sanctions: ${regime.laws.join(", ")}. Official list: ${regime.listName}.`
    : null;

  const base = { screening: SCREENING_LINE, domestic, domesticRegime: regime };

  if (!coverageComplete) {
    return {
      ...base,
      state: "incomplete",
      headline: `Our check of UN, UK, EU and US country sanctions on ${name} is not complete, so we make no statement either way.`,
      predicate: "not fully checked against UN, UK, EU and US country sanctions",
      short: "Check not complete",
      imposers: "",
    };
  }

  const recorded = sanctions?.programs ?? [];
  // An old claims rule never sets the tier. Other programmes beside it are read as usual.
  const programs = recorded.filter((programme) => !isOldClaimsClause(programme));
  const part = REGIONAL_LIMITS[iso2];
  if (recorded.length > 0 && programs.length === 0 && !part) {
    const by = joinList(IMPOSER_ORDER.filter((imposer) => recorded.some((p) => p.imposer === imposer)).map((imposer) => IMPOSER_LABEL[imposer]));
    const rule = `One ${by} rule still bars settling certain old claims`;
    return {
      ...base,
      state: "none",
      oldClaimsOnly: true,
      headline: `${name} is not under UN, UK, EU or US country sanctions. ${rule}; it does not restrict ordinary business.`,
      predicate: `not under UN, UK, EU or US country sanctions (${rule.charAt(0).toLowerCase()}${rule.slice(1)}, which does not restrict ordinary business)`,
      short: "Old claims rule only",
      imposers: by,
    };
  }
  if (programs.length === 0 && part) {
    return {
      ...base,
      state: "none",
      regional: true,
      headline: `${name} as a whole is not under UN, UK, EU or US country sanctions, but ${part.clause}.`,
      predicate: `not under UN, UK, EU or US country sanctions as a whole, but ${part.clause}`,
      short: part.short,
      imposers: "",
    };
  }
  if (programs.length === 0) {
    return {
      ...base,
      state: "none",
      headline: `${name} is not under UN, UK, EU or US country sanctions.`,
      predicate: "not under UN, UK, EU or US country sanctions",
      short: "Not under UN, UK, EU or US country sanctions",
      imposers: "",
    };
  }

  const tierOf = (imposer: SanctionsImposer): SanctionsTier | undefined => {
    const tiers = programs.filter((p) => p.imposer === imposer).map((p) => p.tier);
    return TIER_ORDER.find((t) => tiers.includes(t));
  };
  const groups = TIER_ORDER.map((tier) => ({
    tier,
    imposers: IMPOSER_ORDER.filter((i) => tierOf(i) === tier).map((i) => IMPOSER_LABEL[i]),
  })).filter((g) => g.imposers.length > 0);

  const armsOnly = isArmsEmbargoOnly({ programs });
  const phrase = joinList(groups.map((g) => armsOnly && g.tier === "sectoral"
    ? `${g.imposers.length > 1 ? "arms embargoes" : "an arms embargo"} from the ${joinList(g.imposers)}`
    : `${g.tier} sanctions from the ${joinList(g.imposers)}`));
  const top = groups[0].tier;
  const allImposers = IMPOSER_ORDER.filter((i) => tierOf(i)).map((i) => IMPOSER_LABEL[i]);
  return {
    ...base,
    state: top,
    headline: `${name} is under ${phrase}.`,
    predicate: `under ${phrase}`,
    short: armsOnly ? "Arms embargo in force" : `${top[0].toUpperCase()}${top.slice(1)} sanctions in force`,
    armsEmbargoOnly: armsOnly,
    imposers: joinList(allImposers),
  };
}

/** When the sanctions data was last approved. Kept for records, not shown beside the statement. Taken from the promoted snapshot, never hand-typed. */
export function sanctionsCheckedDate(): string {
  return SANCTIONS_APPROVED_SNAPSHOT.effectiveAt ?? SANCTIONS_CATALOGUE_REVIEWED_AS_OF;
}
