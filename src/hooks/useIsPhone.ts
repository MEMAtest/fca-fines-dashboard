import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 640px)";
const query = () => (typeof window === "undefined" || !window.matchMedia ? null : window.matchMedia(PHONE));

/** True on a phone-width screen, and follows the screen when it is turned. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = query();
      media?.addEventListener?.("change", changed);
      return () => media?.removeEventListener?.("change", changed);
    },
    () => query()?.matches ?? false,
    () => false,
  );
}
