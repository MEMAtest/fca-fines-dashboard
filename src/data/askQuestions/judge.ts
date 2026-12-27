import { relationship } from "../askRelationships.js";
import { nameTokens, type NameIndex } from "../askNames.js";
import { parseAsk } from "../ask.js";
import { understand, type Understanding } from "../askUnderstanding.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "../regulatorCoverage.js";

/** What a question means, written by someone who had not seen how Ask works. */
export interface Meant {
  firm?: string; codes?: string[]; countries?: string[]; years?: [number, number]; topic?: string; sector?: string; min?: number; max?: number;
  /** The company a misspelling was meant to be: Ask must offer it, not choose it silently. */
  suggest?: string;
  /** Ask should decline, or say what it left out. */
  cannot?: boolean;
  /** The question points at part of the answer already on screen. */
  section?: boolean;
}
export interface Item { turns: { q: string; want: Meant }[]; limit?: string }

const squash = (value: string) => nameTokens(value).join("");
const SHORT: Record<string, string[]> = { "royal bank of scotland": ["rbs"], "bank of america": ["bofa"], "ernst young": ["ey", "ernstandyoung"], "ernst & young": ["ey"], ernst: ["ey"], "goldman sachs": ["goldman"] };
const countryOf = (code: string) => PUBLIC_REGULATOR_NAV_ITEMS.find((regulator) => regulator.code.toLowerCase() === code.toLowerCase())?.countryCode;
const same = (a: Iterable<unknown>, b: Iterable<unknown>) => [...new Set(a)].sort().join() === [...new Set(b)].sort().join();

/** The button a visitor would press for the company they meant. */
const choiceFor = (name: string, read: Understanding) => {
  const choices = read.choices ?? [], label = (choice: { label: string }) => squash(choice.label);
  return choices.find((choice) => label(choice).includes(squash(name))) ?? choices.find((choice) => label(choice).includes(squash(name).slice(0, 6)));
};

function compare(want: Meant, read: Understanding, params: URLSearchParams, names: NameIndex): string {
  if (want.section) return read.error ? "wanted part of the answer: " + read.error : "";
  if (want.cannot) return read.error || read.notes?.some((note) => !note.startsWith("I didn’t use")) ? "" : "should say what it cannot do: " + params.get("q");
  const offered = (name: string) => !!choiceFor(name, read);
  const plan = parseAsk(params.get("q") ?? "", 2026);
  if (want.suggest) return offered(want.suggest) || (read.next && squash(plan.firm).startsWith(squash(want.suggest).slice(0, 6))) ? "" : "did not offer the right company: " + (read.error ?? params.get("q"));
  if (want.firm && offered(want.firm)) return "";
  if (read.error || !read.next) return "not read: " + (read.error ?? read.focus);
  const wrong: string[] = [];
  if (want.firm) {
    const scope = params.get("scope") ?? "company";
    const found = squash(plan.firm);
    const right = SHORT[want.firm]?.includes(found) || found.includes(squash(want.firm)) || (found.length > 4 && squash(want.firm).startsWith(found)) || relationship(plan.firm)?.family.brand.toLowerCase() === want.firm
      || (!!plan.firm && names.raws(plan.firm, scope).length > 0 && names.raws(plan.firm, scope).every((raw) => names.raws(want.firm!, "group").includes(raw)));
    if (!right) wrong.push("company " + plan.firm);
  } else if (plan.firm) wrong.push("added company " + plan.firm);
  const places = [...(want.countries ?? []), ...(want.codes ?? []).map(countryOf)];
  if (!same(places, [...plan.countries, ...plan.codes.map(countryOf)])) wrong.push("place " + [...plan.codes, ...plan.countries]);
  else if (want.codes && !want.countries && plan.codes.length && !same(want.codes.map((code) => code.toUpperCase()), plan.codes.map((code) => code.toUpperCase()))) wrong.push("regulator " + plan.codes);
  const years = plan.years.length ? [plan.years[0], plan.years[plan.years.length - 1]] : [];
  if (years.join() !== (want.years ?? []).join()) wrong.push("years " + years);
  const topics = [...plan.topics, ...plan.controlCodes];
  if (want.topic ? !topics.some((topic) => topic.startsWith(want.topic!)) : topics.length) wrong.push("topic " + topics);
  // Once one firm is named, its type no longer matters.
  if (want.sector ? !want.firm && !plan.industries.includes(want.sector) : plan.industries.length) wrong.push("type of firm " + plan.industries);
  if ((want.min ?? 0) !== plan.minimum || (want.max ?? 0) !== plan.maximum) wrong.push(`amount ${plan.minimum} to ${plan.maximum}`);
  return wrong.join("; ");
}

/** Ask every turn in order, as a visitor would, and report the first thing that went wrong. */
export function judge(item: Item, names: NameIndex): string {
  let params = new URLSearchParams();
  for (const { q, want } of item.turns) {
    const read = understand(q, params, names, 2026, 12);
    if (read.next) params = new URLSearchParams(read.next);
    const wrong = compare(want, read, params, names);
    if (wrong) return `“${q}”: ${wrong}`;
    // A visitor picks the company they meant from the buttons.
    const meant = want.suggest ?? want.firm;
    const pick = !read.next && meant ? choiceFor(meant, read) : undefined;
    if (pick) params = new URLSearchParams(pick.next);
  }
  return "";
}
