import { useEffect, useState } from "react";

const matches = (query: string) => typeof window !== "undefined" && Boolean(window.matchMedia?.(query)?.matches);

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(() => matches(query));
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return;
    const change = () => setValue(list.matches);
    change();
    list.addEventListener?.("change", change);
    return () => list.removeEventListener?.("change", change);
  }, [query]);
  return value;
}
