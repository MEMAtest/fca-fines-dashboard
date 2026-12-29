/** The signed-in reader's own country ratings, read once and shared by every page that shows them. Held in memory only. */
import { useEffect, useSyncExternalStore } from "react";
import type { OwnDecision, OwnLevel } from "../data/ownRatings.js";
import { accountCall, checkSession, signedInEmail, subscribeAccount } from "./accountApi.js";
import { requireSignIn } from "./exportAccess.js";

export type OwnRatings = { state: "loading" | "signed-out" | "failed" | "ready"; decisions: readonly OwnDecision[] };
export interface NewDecision { country: string; level: OwnLevel | null; reason: string; reviewOn: string | null }

const NONE: readonly OwnDecision[] = [];
let held: OwnRatings = { state: "loading", decisions: NONE };
/** Whose ratings are held, so one reader's are never shown to the next. */
let owner: string | null = null;
let asking: Promise<void> | null = null;
let users = 0;
const listeners = new Set<() => void>();

function put(next: OwnRatings) {
  held = next;
  listeners.forEach((listener) => listener());
}

async function read(): Promise<void> {
  await checkSession();
  const email = signedInEmail();
  if (!email) {
    owner = null;
    return put({ state: "signed-out", decisions: NONE });
  }
  if (owner === email && held.state === "ready") return;
  put({ state: "loading", decisions: NONE });
  const { status, body } = await accountCall("country-ratings");
  // Somebody else signed in, or this reader left, while the answer was on its way.
  if (signedInEmail() !== email) return;
  owner = email;
  if (status === 200 && Array.isArray(body.decisions)) put({ state: "ready", decisions: body.decisions as OwnDecision[] });
  else put({ state: "failed", decisions: NONE });
}

export function loadOwnRatings(): Promise<void> {
  asking ??= read().finally(() => { asking = null; });
  return asking;
}

subscribeAccount(() => {
  const email = signedInEmail();
  if (email === owner) return;
  owner = null;
  put({ state: email ? "loading" : "signed-out", decisions: NONE });
  // Wait for a read already under way, which will see it was for somebody else.
  if (email && users) void Promise.resolve(asking).then(loadOwnRatings);
});

/** Null when it is saved, otherwise what to tell the reader. Signs them in first if needed. */
export async function saveOwnRating(next: NewDecision): Promise<string | null> {
  if (!signedInEmail() && !(await requireSignIn("rating"))) return "Not saved. Sign in to keep your own ratings.";
  let reply = await accountCall("country-ratings", next);
  if (reply.status === 401) {
    if (!(await requireSignIn("rating"))) return "Not saved. Sign in to keep your own ratings.";
    reply = await accountCall("country-ratings", next);
  }
  const { status, body } = reply;
  if (status !== 200 || !body.decision) return body.message ?? "Not saved. We could not reach RegActions. Check your connection and try again.";
  // Read everything again: another device may have added some.
  if (asking) await asking;
  owner = null;
  await loadOwnRatings();
  const saved = body.decision as OwnDecision;
  if (held.state !== "ready" || !held.decisions.some((item) => item.id === saved.id)) {
    owner = signedInEmail();
    put({ state: "ready", decisions: [saved, ...held.decisions] });
  }
  return null;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const WAITING: OwnRatings = { state: "loading", decisions: NONE };

export function useOwnRatings(): OwnRatings {
  const now = useSyncExternalStore(subscribe, () => held, () => WAITING);
  useEffect(() => {
    users += 1;
    void loadOwnRatings();
    return () => { users -= 1; };
  }, []);
  return now;
}

export const ownRatingsNow = (): OwnRatings => held;

/** For tests. */
export function resetOwnRatings() {
  owner = null;
  asking = null;
  held = { state: "loading", decisions: NONE };
}
