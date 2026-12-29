/** The signed-in reader's own country ratings, read once and shared by every page that shows them. Held in memory only. */
import { useEffect, useSyncExternalStore } from "react";
import type { OwnDecision, OwnLevel } from "../data/ownRatings.js";
import { accountCall, checkSession, recheckSession, signedInEmail, subscribeAccount } from "./accountApi.js";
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

async function read(again = false): Promise<void> {
  const reached = await checkSession();
  const email = signedInEmail();
  if (!email) {
    owner = null;
    // Not knowing who this is is not the same as knowing they are signed out.
    return put({ state: reached ? "signed-out" : "failed", decisions: NONE });
  }
  if (!again && owner === email && held.state === "ready") return;
  if (owner !== email) put({ state: "loading", decisions: NONE });
  owner = email;
  const { status, body } = await accountCall("country-ratings");
  const now = signedInEmail();
  if (now !== email) return now ? read() : put({ state: "signed-out", decisions: NONE });
  if (status === 200 && Array.isArray(body.decisions)) {
    if (body.email !== email) {
      // Another tab signed somebody else in. Nothing of theirs is shown under this name.
      put({ state: "loading", decisions: NONE });
      owner = null;
      await recheckSession();
      return signedInEmail() === email ? put({ state: "failed", decisions: NONE }) : read();
    }
    return put({ state: "ready", decisions: body.decisions as OwnDecision[] });
  }
  // A list already on the page is still right, so it stays.
  if (held.state !== "ready") put({ state: "failed", decisions: NONE });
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

const NOT_SAVED = "Not saved. Sign in to keep your own ratings.";

/** Null when it is saved, otherwise what to tell the reader. Signs them in first if needed. */
export async function saveOwnRating(next: NewDecision): Promise<string | null> {
  if (!signedInEmail() && !(await requireSignIn("rating"))) return NOT_SAVED;
  const send = () => accountCall("country-ratings", { ...next, account: signedInEmail() });
  let reply = await send();
  if (reply.status === 401) {
    if (!(await requireSignIn("rating"))) return NOT_SAVED;
    reply = await send();
  }
  const { status, body } = reply;
  if (body.error === "other_account") {
    await recheckSession();
    return `Not saved. This browser is now signed in as ${signedInEmail() ?? "somebody else"}. Save again to keep it there.`;
  }
  if (status !== 200 || !body.decision) return body.message ?? "Not saved. We could not reach RegActions. Check your connection and try again.";
  // Show it at once if the rest of the list is here, then read everything: another device may have added some.
  const saved = body.decision as OwnDecision;
  if (asking) await asking;
  if (held.state === "ready" && !held.decisions.some((item) => item.id === saved.id)) put({ state: "ready", decisions: [saved, ...held.decisions] });
  asking = read(true).finally(() => { asking = null; });
  await asking;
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
