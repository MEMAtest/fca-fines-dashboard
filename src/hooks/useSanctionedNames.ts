import { useEffect, useState } from "react";
import type { NameList } from "../data/sanctionedNames.js";
import { siteFetch } from "../utils/siteFetch.js";

export type SanctionedNames = { state: "idle" | "loading" | "failed"; lists: [] } | { state: "ready"; lists: NameList[] };

/** One download per visit, shared by the map and the country pages. A failure is not kept, so the next look tries again. */
let held: NameList[] | null = null;
let asking: Promise<NameList[]> | null = null;

function ask(): Promise<NameList[]> {
  asking ??= siteFetch("", "/api/site/country-risk/sanctioned-names")
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { lists } = (await response.json()) as { lists?: NameList[] };
      if (!lists?.length) throw new Error("No list has been read yet");
      held = lists;
      return lists;
    })
    .finally(() => { asking = null; });
  return asking;
}

export const readSanctionedNames = (): Promise<NameList[]> => (held ? Promise.resolve(held) : ask());

export function useSanctionedNames(wanted = true): SanctionedNames {
  const [answer, setAnswer] = useState<SanctionedNames>(() => (held ? { state: "ready", lists: held } : { state: wanted ? "loading" : "idle", lists: [] }));
  useEffect(() => {
    if (!wanted || held) {
      if (held) setAnswer({ state: "ready", lists: held });
      return;
    }
    let here = true;
    setAnswer({ state: "loading", lists: [] });
    ask().then((lists) => here && setAnswer({ state: "ready", lists }), () => here && setAnswer({ state: "failed", lists: [] }));
    return () => { here = false; };
  }, [wanted]);
  return answer;
}
