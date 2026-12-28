import { useEffect, useState, type ComponentType } from "react";
import { flushSync } from "react-dom";
import type { HubModel } from "./model.js";
import type { Checklist } from "./useChecklist.js";

type Report = ComponentType<{ m: HubModel; list: Checklist }>;

/** Fetches the printable report when the page is idle, and puts it in the page only while printing. */
export function usePrintReport(): Report | null {
  const [printing, setPrinting] = useState<Report | null>(null);
  useEffect(() => {
    let report: Report | null = null;
    let alive = true;
    const timer = window.setTimeout(() => {
      import("./PrintReport.js").then((mod) => { if (alive) report = mod.default; }).catch(() => undefined);
    }, 2500);
    // Runs before the shared print code, which opens every folded part and lists the links on the page.
    const before = () => flushSync(() => setPrinting(() => report));
    const after = () => setPrinting(null);
    window.addEventListener("beforeprint", before, { capture: true });
    window.addEventListener("afterprint", after);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener("beforeprint", before, { capture: true });
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return printing;
}
