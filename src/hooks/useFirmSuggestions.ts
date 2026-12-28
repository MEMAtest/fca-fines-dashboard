import { useEffect, useState } from "react";
import { readJSON } from "../api.js";
import type { FineRecord } from "../types.js";
import { displayFirmName } from "../utils/firmName.js";
import { useDebounce } from "./useDebounce.js";

export interface FirmSuggestion { name: string; regulators: string[] }
export type FirmLookup = "idle" | "looking" | "done" | "failed";

const SHOWN = 4;
export const SHORTEST_FIRM_QUERY = 3;
const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Names that contain a word starting with what was typed, each once. The search also matches case text, which is not a name. */
export function firmSuggestions(records: Array<Pick<FineRecord, "firm_individual" | "regulator">>, query: string): FirmSuggestion[] {
  const typed = plain(query.trim());
  const found = new Map<string, FirmSuggestion>();
  for (const record of records) {
    const name = displayFirmName(record.firm_individual);
    if (!` ${plain(name)}`.includes(` ${typed}`)) continue;
    const known = found.get(plain(name));
    if (!known) found.set(plain(name), { name, regulators: [record.regulator] });
    else if (!known.regulators.includes(record.regulator)) known.regulators.push(record.regulator);
  }
  // A name that opens with the typed word is the likelier one.
  return [...found.values()]
    .sort((a, b) => Number(plain(b.name).startsWith(typed)) - Number(plain(a.name).startsWith(typed)))
    .slice(0, SHOWN);
}

/** Looks up firm and person names as someone types, once they pause. */
export function useFirmSuggestions(query: string, active: boolean): { firms: FirmSuggestion[]; lookup: FirmLookup } {
  const typed = query.trim();
  const settled = useDebounce(typed, 300);
  const [answer, setAnswer] = useState<{ for: string; firms: FirmSuggestion[]; failed: boolean } | null>(null);
  const wanted = active && settled.length >= SHORTEST_FIRM_QUERY;

  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController();
    readJSON<{ results?: FineRecord[] }>(`/api/site/unified/search?${new URLSearchParams({ q: settled, limit: "50" })}`, { signal: stop.signal })
      .then((body) => setAnswer({ for: settled, firms: firmSuggestions(body.results ?? [], settled), failed: false }))
      .catch(() => { if (!stop.signal.aborted) setAnswer({ for: settled, firms: [], failed: true }); });
    return () => stop.abort();
  }, [settled, wanted]);

  if (typed.length < SHORTEST_FIRM_QUERY) return { firms: [], lookup: "idle" };
  if (answer?.for !== typed) return { firms: [], lookup: "looking" };
  return { firms: answer.firms, lookup: answer.failed ? "failed" : "done" };
}
