import { useCallback, useSyncExternalStore } from "react";
import { isFirmHome, type FirmHome } from "../data/countryRules.js";

const KEY = "regactions:firm-home";
const listeners = new Set<() => void>();
/** Used when the browser will not store anything, so the choice still lasts for this visit. */
let chosen: FirmHome | null | undefined;

function read(): FirmHome | null {
  if (chosen !== undefined) return chosen;
  try {
    const kept = window.localStorage.getItem(KEY);
    chosen = isFirmHome(kept) ? kept : null;
  } catch {
    chosen = null;
  }
  return chosen;
}

/** Where the reader's firm is based. Asked once and kept on this device. */
export function useFirmHome(): [FirmHome | null, (next: FirmHome) => void] {
  const home = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, read, () => null);
  const choose = useCallback((next: FirmHome) => {
    chosen = next;
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // The choice still holds until the page is closed.
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [home, choose];
}
