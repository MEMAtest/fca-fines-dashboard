import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import type { ExportRequest } from "./accountApi.js";
import { registerExportDialog } from "./exportAccess.js";
import { ExportAccessDialog } from "./ExportAccessDialog.js";

interface Pending {
  request: ExportRequest;
  reason: "signed-out" | "failed";
  resolve: (allowed: boolean) => void;
}

/** Shows the sign-up dialog when an export needs it. Mounted once, in the site layout. */
export function ExportAccessHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);
  const { pathname } = useLocation();

  const finish = useCallback((allowed: boolean) => {
    current.current?.resolve(allowed);
    current.current = null;
    setPending(null);
  }, []);

  useEffect(() => {
    const unregister = registerExportDialog((request, reason) => new Promise<boolean>((resolve) => {
      if (current.current) return resolve(false);
      current.current = { request, reason, resolve };
      setPending(current.current);
    }));
    return () => {
      unregister();
      current.current?.resolve(false);
      current.current = null;
    };
  }, []);

  // Leaving the page drops the export that was waiting on it.
  useEffect(() => () => finish(false), [pathname, finish]);

  return pending
    ? <ExportAccessDialog request={pending.request} reason={pending.reason} onDone={finish} />
    : null;
}
