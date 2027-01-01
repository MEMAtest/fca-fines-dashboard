import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accountCall, checkSession, signedInEmail, subscribeAccount, timesSignedOut } from "../../account/accountApi.js";
import { requireSignIn } from "../../account/exportAccess.js";
import { mergeWork, readCopy, used, writeCopy, type ActivityWork, type Kept, type Saved, type Work } from "./checklistCopies.js";
import { withDefaults, type Activity, type ActivityId, type Check } from "./treatmentPlan.js";

export type { ActivityWork } from "./checklistCopies.js";
export { checklistKey } from "./checklistCopies.js";

export const EMPTY_WORK: ActivityWork = { answers: {}, done: [], points: {}, notes: {} };

/** Where the last save went. "device" means the account copy is missing or older. */
export type SavedIn = "device" | "account";

/** How many times to put two copies together before giving up, when another device keeps saving. */
const TRIES = 3;

/**
 * A checklist per country. It is always kept on this device when the reader
 * saves it, and in their account too once they are signed in, so it opens anywhere.
 */
export function useChecklist(iso2: string) {
  const [work, setWork] = useState<Work>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [savedIn, setSavedIn] = useState<SavedIn>("device");
  const [state, setState] = useState<"clean" | "changed" | "saving" | "failed">("clean");
  const email = useSyncExternalStore(subscribeAccount, signedInEmail, () => null);
  const signOuts = useSyncExternalStore(subscribeAccount, timesSignedOut, () => 0);
  const shown = useRef(iso2);
  /** The newest work, for a save that waits on a sign-in or a slow answer. */
  const latest = useRef<Work>({});
  /** The account copy that `latest` already takes in. */
  const base = useRef<string | null>(null);
  const cleared = useRef<ActivityId[]>([]);
  const touched = useRef(false);

  const put = useCallback((next: Work) => {
    latest.current = next;
    setWork(next);
  }, []);

  const show = useCallback((saved: Saved | null) => {
    touched.current = false;
    base.current = saved?.base ?? null;
    cleared.current = saved?.cleared ?? [];
    put(saved?.work ?? {});
    setSavedAt(saved && (Object.keys(saved.work).length || saved.cleared?.length) ? saved.savedAt : null);
    setSavedIn(saved?.synced ? "account" : "device");
    setState("clean");
  }, [put]);

  // A new country, or the last reader signed out: start from what this reader may see.
  useEffect(() => {
    shown.current = iso2;
    show(readCopy(iso2, signedInEmail()));
    if (iso2) void checkSession();
  }, [iso2, signOuts, show]);

  // Signed in: bring in what the account holds.
  useEffect(() => {
    if (!iso2 || !email) return;
    let alive = true;
    const local = readCopy(iso2, email);
    if (!touched.current && local) show(local);
    void accountCall(`checklist?country=${iso2}`).then(({ status, body }) => {
      if (!alive || status !== 200) return;
      const kept = body.saved as Kept | null | undefined;
      const own = readCopy(iso2, email);
      if (!kept?.work) {
        // It was emptied on another device.
        if (own?.synced && !touched.current) {
          writeCopy(iso2, { savedAt: "", work: {} });
          show(null);
        }
        return;
      }
      if (base.current && kept.savedAt <= base.current) return;
      if (!touched.current && (!own || own.synced)) {
        const copy: Saved = { ...kept, owner: email, synced: true, base: kept.savedAt };
        writeCopy(iso2, copy);
        return show(copy);
      }
      put(mergeWork(latest.current, kept.work, cleared.current));
      base.current = kept.savedAt;
    });
    return () => { alive = false; };
  }, [iso2, email, put, show]);

  const update = useCallback((activity: ActivityId, change: (current: ActivityWork) => Partial<ActivityWork>) => {
    touched.current = true;
    const before = { ...EMPTY_WORK, ...latest.current[activity] };
    put({ ...latest.current, [activity]: { ...before, ...change(before) } });
    setState("changed");
  }, [put]);

  /** Empties one activity, ready for the next customer. Nothing saved changes until the reader saves. */
  const clear = useCallback((activity: ActivityId) => {
    touched.current = true;
    cleared.current = [...new Set([...cleared.current, activity])];
    const { [activity]: _gone, ...rest } = latest.current;
    put(rest);
    setState("changed");
  }, [put]);

  const save = useCallback(async () => {
    const at = new Date().toISOString();
    const here = () => shown.current === iso2;
    setState("saving");
    const keep = (extra: Partial<Saved>) => {
      const owner = signedInEmail();
      // Signed out there is no account copy to empty, so nothing is remembered about it.
      return writeCopy(iso2, { savedAt: at, work: kept, base: base.current, ...(owner ? { owner, cleared: cleared.current } : {}), ...extra });
    };
    let kept = used(latest.current);
    const onDevice = keep({});
    for (let tries = 0; signedInEmail() && tries < TRIES; tries += 1) {
      const { status, body } = await accountCall("checklist", { country: iso2, work: kept, base: base.current });
      // The reader may have moved to another country while this was on its way.
      if (!here()) {
        if (status === 200 && body.savedAt) writeCopy(iso2, { savedAt: body.savedAt, work: kept, base: body.savedAt, synced: true, owner: signedInEmail() ?? undefined });
        return;
      }
      const other = body.saved as Kept | null | undefined;
      if (status === 409 && other?.work) {
        // Another device saved since this one last looked: keep both, and save again.
        put(mergeWork(latest.current, other.work, cleared.current));
        base.current = other.savedAt;
        kept = used(latest.current);
        keep({});
        continue;
      }
      if (status !== 200) break;
      const saved = body.savedAt ?? null;
      base.current = saved;
      cleared.current = [];
      keep({ savedAt: saved ?? at, synced: true });
      setSavedAt(saved);
      setSavedIn("account");
      return setState((now) => (now === "changed" ? now : "clean"));
    }
    if (!onDevice) return setState("failed");
    setSavedAt(Object.keys(kept).length || cleared.current.length && signedInEmail() ? at : null);
    setSavedIn("device");
    setState((now) => (now === "changed" ? now : "clean"));
  }, [iso2, put]);

  /** Offered after a save on this device only: sign in, then add the same checklist to the account. */
  const keepEverywhere = useCallback(async () => {
    if (await requireSignIn()) {
      touched.current = true;
      await save();
    }
  }, [save]);

  const workFor = (activity: ActivityId): ActivityWork => ({ ...EMPTY_WORK, ...work[activity] });
  return { workFor, update, clear, save, keepEverywhere, savedAt, savedIn, state, signedIn: Boolean(email), empty: !Object.keys(work).length };
}
export type Checklist = ReturnType<typeof useChecklist>;

/** The checklist as plain text, ready to paste into a customer file. */
export function checklistText(input: { country: string; activity: Activity; rating: string; level: string; sanctions: string; date: string; checks: Check[]; work: ActivityWork; treatmentNote?: string | null }): string {
  const { activity, checks, work } = input;
  const answers = withDefaults(activity, work.answers);
  const given = activity.questions.flatMap((question) => {
    const chosen = question.options.find(([id]) => id === answers[question.id]);
    return chosen ? [`${question.label.replace(/\?$/, "")}: ${chosen[1]}`] : [];
  });
  return [
    `${activity.title}: ${input.country}`,
    `${input.rating}. Level: ${input.level}. ${input.date}.`,
    ...(input.treatmentNote ? [input.treatmentNote] : []),
    input.sanctions,
    `${given.join(". ")}.`,
    "",
    ...checks.flatMap((item) => [
      `[${work.done.includes(item.key) ? "x" : " "}] ${item.title}`,
      ...item.consider.map((point, index) => `    [${work.points[item.key]?.includes(index) ? "x" : " "}] ${point}`),
      ...(work.notes[item.key] ? [`    Note: ${work.notes[item.key]}`] : []),
    ]),
    "",
    "General prompts from RegActions, not legal advice.",
  ].join("\n");
}
