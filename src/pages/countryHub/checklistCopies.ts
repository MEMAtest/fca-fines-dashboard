/**
 * The copies of a checklist: one on this device, one in the reader's account.
 *
 * Two rules matter more than anything else here. Work is never lost because
 * another device saved first, and one person's work never reaches another
 * person who uses the same computer.
 */
import type { ActivityId, Answers } from "./treatmentPlan.js";

export interface ActivityWork {
  answers: Answers;
  /** Checks ticked, by Check.key: the key belongs to the exact wording, not to its place in the list. */
  done: string[];
  /** Points ticked inside a check, by Check.key. */
  points: Record<string, number[]>;
  notes: Record<string, string>;
}
export type Work = Partial<Record<ActivityId, ActivityWork>>;
/** What the account holds. */
export interface Kept { savedAt: string; work: Work }
/** What this device holds. */
export interface Saved extends Kept {
  /** Whose account it belongs to. Missing when it was saved signed out. */
  owner?: string;
  /** The account has exactly this. */
  synced?: boolean;
  /** The account copy this work started from. */
  base?: string | null;
  /** Emptied here, but not yet in the account. */
  cleared?: ActivityId[];
}

/** v1 filed ticks by position, so one could show against a check nobody had made. Those cannot be trusted and are not read. */
const PREFIX = "regactions:country-checklist:v2:";
export const checklistKey = (iso2: string) => `${PREFIX}${iso2}`;
const NOTE_LIMIT = 500;

function parse(text: string | null): Saved | null {
  try {
    const saved = JSON.parse(text ?? "null") as Saved | null;
    return saved && typeof saved === "object" && saved.work ? saved : null;
  } catch {
    return null;
  }
}

/** This device's copy, if this reader may see it. An account copy is only for the person whose account it is. */
export function readCopy(iso2: string, reader: string | null): Saved | null {
  try {
    const saved = parse(window.localStorage.getItem(checklistKey(iso2)));
    return saved && (!saved.owner || saved.owner === reader) ? saved : null;
  } catch {
    return null;
  }
}

export function writeCopy(iso2: string, next: Saved): boolean {
  try {
    if (Object.keys(next.work).length || next.cleared?.length) window.localStorage.setItem(checklistKey(iso2), JSON.stringify(next));
    else window.localStorage.removeItem(checklistKey(iso2));
    return true;
  } catch {
    return false;
  }
}

/** After signing out, nothing that is safely in the account stays on the computer. */
export function removeAccountCopies(): void {
  try {
    const names = Array.from({ length: window.localStorage.length }, (_, at) => window.localStorage.key(at) ?? "");
    for (const key of names.filter((name) => name.startsWith(PREFIX))) {
      const saved = parse(window.localStorage.getItem(key));
      if (saved?.owner && saved.synced) window.localStorage.removeItem(key);
    }
  } catch {
    // Storage is blocked, so there is nothing kept here to remove.
  }
}

/** Only what the reader has actually put in: an activity they merely opened is not kept. */
export function used(work: Work): Work {
  return Object.fromEntries(Object.entries(work).filter(([, item]) => item
    && (item.done.length || Object.keys(item.answers).length || Object.values(item.points).some((list) => list.length) || Object.values(item.notes).some(Boolean))));
}

const joined = <T,>(a: T[] = [], b: T[] = []) => [...new Set([...a, ...b])];

function joinNote(mine = "", theirs = ""): string {
  if (!theirs || mine.includes(theirs)) return mine;
  if (!mine || theirs.includes(mine)) return theirs;
  return `${mine}\n${theirs}`.slice(0, NOTE_LIMIT);
}

/**
 * Both copies changed since they last agreed, so everything in either is kept.
 * The reader's own answers win where the two differ, and what they emptied stays empty.
 */
export function mergeWork(mine: Work, theirs: Work, cleared: ActivityId[] = []): Work {
  const out: Work = { ...mine };
  for (const [id, other] of Object.entries(theirs) as Array<[ActivityId, ActivityWork]>) {
    if (cleared.includes(id)) continue;
    const own = mine[id];
    if (!own) {
      out[id] = other;
      continue;
    }
    out[id] = {
      answers: { ...other.answers, ...own.answers },
      done: joined(own.done, other.done),
      points: Object.fromEntries(joined(Object.keys(own.points), Object.keys(other.points)).map((key) => [key, joined(own.points[key], other.points[key]).sort((a, b) => a - b)])),
      notes: Object.fromEntries(joined(Object.keys(own.notes), Object.keys(other.notes)).map((key) => [key, joinNote(own.notes[key], other.notes[key])])),
    };
  }
  return out;
}
