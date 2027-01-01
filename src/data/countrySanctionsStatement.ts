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

/** True when every sector-wide programme is an arms embargo. Named-party lists may sit beside it. */
export function isArmsEmbargoOnly(sanctions?: Pick<CountrySanctions, "programs">): boolean {
  const programs = sanctions?.programs ?? [];
  const sectoral = programs.filter((p) => p.tier === "sectoral");
  return sectoral.length > 0 && sectoral.every(isArmsEmbargo) && !programs.some((p) => p.tier === "comprehensive");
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

  const programs = sanctions?.programs ?? [];
  const part = REGIONAL_LIMITS[iso2];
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

  const armsOnly = isArmsEmbargoOnly(sanctions);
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
