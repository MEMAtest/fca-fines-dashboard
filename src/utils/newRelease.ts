/**
 * A page opened while a release goes out can ask for files that have just been
 * replaced. Loading it again fixes that, but the new version can take a few
 * seconds to reach everyone, so try up to three times before showing a message.
 * index.html holds the same rule for the first file, which loads before this one.
 */
const KEY = "page-reloads";
const WAITS = [0, 2_000, 5_000];
const FRESH_START_MS = 60_000;

export const isMissingFile = (error: unknown) =>
  /dynamically imported module|module script|chunkloaderror|import.*failed|unable to preload/i.test(error instanceof Error ? error.message : String(error));

/** How long to wait before loading the page again, or null when it is time to stop. */
export function nextReloadWait(store: Pick<Storage, "getItem" | "setItem">, now = Date.now()): number | null {
  const [tries, since] = (store.getItem(KEY) ?? "").split(":").map(Number);
  const fresh = !since || now - since > FRESH_START_MS;
  const used = fresh ? 0 : tries;
  if (used >= WAITS.length) return null;
  store.setItem(KEY, `${used + 1}:${fresh ? now : since}`);
  return WAITS[used];
}

/** Loads the page again if that may help. False means the reader needs a message. */
export function reloadForNewRelease(): boolean {
  try {
    const wait = nextReloadWait(window.sessionStorage);
    if (wait === null) return false;
    window.setTimeout(() => window.location.reload(), wait);
    return true;
  } catch {
    // Without storage the tries cannot be counted, and the page could reload for ever.
    return false;
  }
}

export function pageLoaded() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
