import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { downloadWorkbook } from "./downloadWorkbook.js";

/** The whole table in Excel, with its history and the reader's own ratings. */
export function DownloadButton({ label = "Download Excel" }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setProblem(null);
    setProblem(await downloadWorkbook());
    setBusy(false);
  };
  return (
    <span className="co-download">
      <button type="button" className="px-button" onClick={() => void start()} disabled={busy} data-track="country ratings excel">
        <FileSpreadsheet size={18} aria-hidden="true" /> {busy ? "Preparing…" : label}
      </button>
      {problem && <span role="alert">{problem}</span>}
    </span>
  );
}
