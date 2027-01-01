import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import PrintReport from "./PrintReport.js";

/** Native print cannot wait for a chunk. Load with the country route, mount only for print. */
export function usePrintReport(): typeof PrintReport | null {
  const [printing, setPrinting] = useState(false);
  useLayoutEffect(() => {
    // Render before both the browser's print snapshot and the shared print handler.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before, { capture: true });
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before, { capture: true });
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return printing ? PrintReport : null;
}
