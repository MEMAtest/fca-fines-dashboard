import { useCallback, useEffect, useState } from "react";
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

/** A checklist per country, kept on this device only and only when the reader saves it. */
export function useChecklist(iso2: string) {
  const [work, setWork] = useState<Saved["work"]>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [state, setState] = useState<"clean" | "changed" | "failed">("clean");
  useEffect(() => {
    const saved = read(iso2);
    setWork(saved?.work ?? {});
    setSavedAt(saved?.savedAt ?? null);
    setState("clean");
  }, [iso2]);

  const update = useCallback((activity: ActivityId, change: (current: ActivityWork) => Partial<ActivityWork>) => {
    setWork((current) => {
      const before = { ...EMPTY_WORK, ...current[activity] };
      return { ...current, [activity]: { ...before, ...change(before) } };
    });
    setState("changed");
  }, []);

  const save = useCallback(() => {
    const at = new Date().toISOString();
    try {
      window.localStorage.setItem(checklistKey(iso2), JSON.stringify({ savedAt: at, work } satisfies Saved));
      setSavedAt(at);
      setState("clean");
    } catch {
      setState("failed");
    }
  }, [iso2, work]);

  const workFor = (activity: ActivityId): ActivityWork => ({ ...EMPTY_WORK, ...work[activity] });
  return { workFor, update, save, savedAt, state };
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
