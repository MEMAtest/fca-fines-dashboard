/** What this browser knows about a watch. The server holds the real record. */
export type WatchState = "off" | "requested" | "on";
export const WATCH_EVENT = "regactions:watch";
const key = (path: string) => `regactions:watch:${path}`;

export function watchState(path: string): WatchState {
  try {
    const value = window.localStorage.getItem(key(path));
    return value === "requested" || value === "on" ? value : "off";
  } catch {
    return "off";
  }
}

export function setWatchState(path: string, state: WatchState) {
  try {
    if (state === "off") window.localStorage.removeItem(key(path));
    else window.localStorage.setItem(key(path), state);
  } catch {
    // Private browsing: the email still works, the label just resets.
  }
  window.dispatchEvent(new Event(WATCH_EVENT));
}
