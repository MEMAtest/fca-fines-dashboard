import { useState } from "react";
import { Download } from "lucide-react";
import { exportData } from "../utils/export.js";
import { requireExportAccess } from "../account/exportAccess.js";
import { ExportAccountLine } from "../account/ExportAccountLine.js";
import type { FineRecord } from "../types.js";

interface ExportMenuProps {
  records: FineRecord[];
  filename: string;
  targetElementId?: string;
}

const FORMATS: Array<{
  label: string;
  format: "csv" | "xlsx" | "json" | "pdf" | "png";
}> = [
  { label: "CSV", format: "csv" },
  { label: "Excel", format: "xlsx" },
  { label: "JSON", format: "json" },
  { label: "PDF", format: "pdf" },
  { label: "PNG (chart)", format: "png" },
];

export function ExportMenu({
  records,
  filename,
  targetElementId,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [loadingFormat, setLoadingFormat] = useState<string | null>(null);

  async function handleExport(
    format: ExportMenuProps["records"][number] extends never
      ? never
      : "csv" | "xlsx" | "json" | "pdf" | "png",
  ) {
    try {
      setLoadingFormat(format);
      const grant = await requireExportAccess({ what: "fines records", format, rows: records.length });
      if (!grant) return;
      await exportData({
        grant,
        filename,
        format,
        records,
        elementId: targetElementId,
      });
    } catch (error) {
      console.error("Export failed", error);
    } finally {
      setLoadingFormat(null);
      setOpen(false);
    }
  }

  return (
    <div className="export-menu">
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Download size={16} />
        Export
      </button>
      {open && (
        <div className="export-menu__dropdown">
          {FORMATS.map((item) => (
            <button
              key={item.format}
              type="button"
              onClick={() => handleExport(item.format)}
              disabled={!!loadingFormat}
            >
              {loadingFormat === item.format ? "Working…" : item.label}
            </button>
          ))}
          <ExportAccountLine check />
        </div>
      )}
    </div>
  );
}
