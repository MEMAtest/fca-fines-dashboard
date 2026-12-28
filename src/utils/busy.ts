/** Counts the page's own data requests, so one line across the top can say the site is working. */
let open = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const isBusy = () => open > 0;

export function onBusy(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Marks the page as busy until this work settles, whether it succeeds, fails or is cancelled. */
export function whileBusy<T>(work: Promise<T>): Promise<T> {
  open++;
  tell();
  return work.finally(() => { open--; tell(); });
}
