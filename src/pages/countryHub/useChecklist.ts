import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accountCall, checkSession, signedInEmail, subscribeAccount } from "../../account/accountApi.js";
import { requireSignIn } from "../../account/exportAccess.js";
import { withDefaults, type Activity, type ActivityId, type Answers, type Check } from "./treatmentPlan.js";

export interface ActivityWork {
  answers: Answers;
  /** Checks ticked, by Check.key: the key belongs to the exact wording, not to its place in the list. */
  done: string[];
  /** Points ticked inside a check, by Check.key. */
  points: Record<string, number[]>;
  notes: Record<string, string>;
}
interface Saved { savedAt: string; work: Partial<Record<ActivityId, ActivityWork>> }

export const EMPTY_WORK: ActivityWork = { answers: {}, done: [], points: {}, notes: {} };
/** v1 filed ticks by position, so one could show against a check nobody had made. Those cannot be trusted and are not read. */
export const checklistKey = (iso2: string) => `regactions:country-checklist:v2:${iso2}`;

function read(iso2: string): Saved | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(checklistKey(iso2)) ?? "null") as Saved | null;
    return saved && typeof saved === "object" && saved.work ? saved : null;
  } catch {
    return null;
  }
}

/** Only what the reader has actually put in: an activity they merely opened is not kept. */
function used(work: Saved["work"]): Saved["work"] {
  return Object.fromEntries(Object.entries(work).filter(([, item]) => item
    && (item.done.length || Object.keys(item.answers).length || Object.values(item.points).some((list) => list.length) || Object.values(item.notes).some(Boolean))));
}

/** Where the last save went. "device" means the account copy is missing or older. */
export type SavedIn = "device" | "account";

async function keepInAccount(iso2: string, work: Saved["work"]): Promise<{ savedAt: string | null } | null> {
  const { status, body } = await accountCall("checklist", { country: iso2, work });
  return status === 200 ? { savedAt: body.savedAt ?? null } : null;
}

/**
 * A checklist per country. It is always kept on this device when the reader
 * saves it, and in their account too once they are signed in, so it opens anywhere.
 */
export function useChecklist(iso2: string) {
  const [work, setWork] = useState<Saved["work"]>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [savedIn, setSavedIn] = useState<SavedIn>("device");
  const [state, setState] = useState<"clean" | "changed" | "saving" | "failed">("clean");
  const email = useSyncExternalStore(subscribeAccount, signedInEmail, () => null);
  // Set by the reader's first change, so a slow answer from the account never replaces what they are doing.
  const touched = useRef(false);
  const shown = useRef(iso2);

  const store = useCallback((next: Saved) => {
    try {
      if (Object.keys(next.work).length) window.localStorage.setItem(checklistKey(iso2), JSON.stringify(next));
      else window.localStorage.removeItem(checklistKey(iso2));
      return true;
    } catch {
      return false;
    }
  }, [iso2]);

  useEffect(() => {
    shown.current = iso2;
    touched.current = false;
    const saved = read(iso2);
    setWork(saved?.work ?? {});
    setSavedAt(saved?.savedAt ?? null);
    setSavedIn("device");
    setState("clean");
    if (iso2) void checkSession();
  }, [iso2]);

  // Signed in: the newer of the two copies is shown.
  useEffect(() => {
    if (!iso2 || !email) return;
    let alive = true;
    void accountCall(`checklist?country=${iso2}`).then(({ status, body }) => {
      const kept = status === 200 ? body.saved as Saved | null | undefined : null;
      if (!alive || !kept?.work || touched.current) return;
      const local = read(iso2);
      if (local && local.savedAt > kept.savedAt) return;
      setWork(kept.work);
      setSavedAt(kept.savedAt);
      setSavedIn("account");
      store(kept);
    });
    return () => { alive = false; };
  }, [iso2, email, store]);

  const update = useCallback((activity: ActivityId, change: (current: ActivityWork) => Partial<ActivityWork>) => {
    touched.current = true;
    setWork((current) => {
      const before = { ...EMPTY_WORK, ...current[activity] };
      return { ...current, [activity]: { ...before, ...change(before) } };
    });
    setState("changed");
  }, []);

  /** Empties one activity, ready for the next customer. Nothing saved changes until the reader saves. */
  const clear = useCallback((activity: ActivityId) => {
    touched.current = true;
    setWork(({ [activity]: _gone, ...rest }) => rest);
    setState("changed");
  }, []);

  const save = useCallback(async () => {
    const kept = used(work);
    const at = new Date().toISOString();
    const onDevice = store({ savedAt: at, work: kept });
    const finish = (result: { savedAt: string | null } | null) => {
      // The reader may have moved to another country while this was on its way.
      if (shown.current !== iso2) return;
      if (!onDevice && !result) return setState("failed");
      if (result?.savedAt) store({ savedAt: result.savedAt, work: kept });
      setSavedAt(Object.keys(kept).length ? result?.savedAt ?? at : null);
      setSavedIn(result ? "account" : "device");
      setState((now) => (now === "changed" ? now : "clean"));
    };
    setState("saving");
    if (!signedInEmail()) return finish(null);
    finish(await keepInAccount(iso2, kept));
  }, [iso2, work, store]);

  /** Offered after a save on this device only: sign in, then put the same checklist in the account. */
  const keepEverywhere = useCallback(async () => {
    if (await requireSignIn()) {
      touched.current = true;
      await save();
    }
  }, [save]);

  const workFor = (activity: ActivityId): ActivityWork => ({ ...EMPTY_WORK, ...work[activity] });
  return { workFor, update, clear, save, keepEverywhere, savedAt, savedIn, state, signedIn: Boolean(email) };
}
export type Checklist = ReturnType<typeof useChecklist>;

/** The checklist as plain text, ready to paste into a customer file. */
export function checklistText(input: { country: string; activity: Activity; rating: string; level: string; sanctions: string; date: string; checks: Check[]; work: ActivityWork }): string {
  const { activity, checks, work } = input;
  const answers = withDefaults(activity, work.answers);
  const given = activity.questions.flatMap((question) => {
    const chosen = question.options.find(([id]) => id === answers[question.id]);
    return chosen ? [`${question.label.replace(/\?$/, "")}: ${chosen[1]}`] : [];
  });
  return [
    `${activity.title}: ${input.country}`,
    `${input.rating}. Level: ${input.level}. ${input.date}.`,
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
