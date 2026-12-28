import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { isBusy, onBusy } from "../utils/busy.js";
import "../styles/waiting.css";

/** After this long, say that the wait is not a fault. */
const SLOW_MS = 6000;

/**
 * What a visitor sees while something loads. It fades in after a moment, so a quick
 * reply never flashes a spinner, and speaks up if the wait turns out to be a long one.
 */
export function Waiting({ children, shape = "line", rows = 0 }: { children: ReactNode; shape?: "line" | "panel" | "page"; rows?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={`waiting waiting--${shape}`}>
      <p className="waiting__text" role="status">
        <span className="waiting__mark" aria-hidden="true" />
        <span>{children}{slow && " This is taking longer than usual."}</span>
      </p>
      {rows > 0 && <Bones rows={rows} />}
    </div>
  );
}

/** Grey shapes that hold the space the answer will fill. */
export function Bones({ rows }: { rows: number }) {
  return <div className="bones" aria-hidden="true">{Array.from({ length: rows }, (_, row) => <i key={row} />)}</div>;
}

/** The thin line across the top of every page, shown once data has taken longer than a moment. */
export function PageProgress() {
  const busy = useSyncExternalStore(onBusy, isBusy, () => false);
  return <div className={`page-progress${busy ? " is-busy" : ""}`} aria-hidden="true"><i /></div>;
}
