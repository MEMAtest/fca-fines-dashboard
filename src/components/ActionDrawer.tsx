import { csvCell } from "../utils/csvFile.js";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileSearch,
  Filter,
  Search,
  X,
} from "lucide-react";
import type { FineRecord } from "../types.js";
import {
  getBestRecordSourceUrl,
  getRecordListingUrl,
} from "../utils/sourceLinks.js";
import { formatWorkspaceAmount } from "../utils/workspaceAnalytics.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { useEvidenceModal } from "./EvidenceModalProvider.js";
import { FineAmount } from "./FineAmount.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import { displayFirmName } from "../utils/firmName.js";
import { trackEvent } from "../utils/analytics.js";
import { saveFile } from "../utils/fileDownload.js";
import { requireExportAccess } from "../account/exportAccess.js";
import { ExportAccountLine } from "../account/ExportAccountLine.js";

interface ActionDrawerProps {
  open: boolean;
  title: string;
  description?: string;
  records: FineRecord[];
  currency?: string;
  surface?: string;
  regulator?: string;
  onClose: () => void;
  onApplyFilter?: () => void;
}

type SortKey = "date" | "amount" | "firm";

const escapeCsv = (value: string | number | null | undefined) => csvCell(value);

function recordAmount(record: FineRecord, currency: string) {
  const currencyAmount = currency === "EUR" ? record.amount_eur : record.amount_gbp;
  const amount = currencyAmount ?? record.amount;
  return Number.isFinite(amount) ? amount : 0;
}

function hasDisclosedAmount(record: FineRecord, amount: number) {
  if (record.requires_amount_review || record.amount_disclosed === false || amount <= 0) return false;
  if (record.monetary_penalty_status) return record.monetary_penalty_status === "disclosed";
  return record.amount_disclosed ?? amount > 0;
}

async function downloadCsv(records: FineRecord[], surface: string, regulator?: string) {
  const grant = await requireExportAccess({ what: "case list", format: "csv", rows: records.length });
  if (!grant) return;
  const rows = [
    ["Date", "Firm or individual", "Regulator", "Breach type", "Amount GBP", "Source"],
    ...records.map((record) => [
      record.date_issued,
      record.firm_individual,
      record.regulator,
      record.breach_type ?? "",
      hasDisclosedAmount(record, recordAmount(record, "GBP"))
        ? recordAmount(record, "GBP")
        : null,
      getBestRecordSourceUrl(record) ?? getRecordListingUrl(record) ?? "",
    ]),
  ];
  const blob = new Blob(
    [rows.map((row) => row.map(escapeCsv).join(",")).join("\n")],
    { type: "text/csv;charset=utf-8" },
  );
  saveFile(grant, blob, `regactions-${new Date().toISOString().slice(0, 10)}.csv`);
  trackEvent("evidence_export_completed", { format: "csv", surface, regulator });
}

export function ActionDrawer({
  open,
  title,
  description,
  records,
  currency = "GBP",
  surface = "workspace_drawer",
  regulator,
  onClose,
  onApplyFilter,
}: ActionDrawerProps) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(1);
  const previousOpen = useRef(false);
  const { openEvidence } = useEvidenceModal();
  const pageSize = 12;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open]);

  useEffect(() => setPage(1), [query, records]);

  useEffect(() => {
    if (open && !previousOpen.current) {
      trackEvent("evidence_drawer_opened", {
        surface,
        regulator,
        source: "action_drawer",
      });
    }
    previousOpen.current = open;
  }, [open, regulator, surface]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return records
      .filter((record) => {
        if (!normalized) return true;
        return [
          record.firm_individual,
          record.regulator,
          record.breach_type,
          record.summary,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      })
      .sort((left, right) => {
        let comparison = 0;
        if (sortKey === "amount") comparison = left.amount - right.amount;
        else if (sortKey === "firm") comparison = left.firm_individual.localeCompare(right.firm_individual);
        else comparison = left.date_issued.localeCompare(right.date_issued);
        return descending ? -comparison : comparison;
      });
  }, [descending, query, records, sortKey]);

  if (!open) return null;

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const paged = visible.slice((page - 1) * pageSize, page * pageSize);
  const total = records.reduce((sum, record) => {
    const amount = recordAmount(record, currency);
    return sum + (hasDisclosedAmount(record, amount) ? amount : 0);
  }, 0);

  const chooseSort = (key: SortKey) => {
    if (sortKey === key) setDescending((value) => !value);
    else {
      setSortKey(key);
      setDescending(true);
    }
  };

  return (
    <div className="action-drawer" role="dialog" aria-modal="true" aria-labelledby="action-drawer-title">
      <button type="button" className="action-drawer__scrim" onClick={onClose} aria-label="Close action details" />
      <section className="action-drawer__panel">
        <header className="action-drawer__header">
          <div>
            <span>Underlying enforcement actions</span>
            <h2 id="action-drawer-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>

        <div className="action-drawer__summary">
          <div><strong>{records.length.toLocaleString("en-GB")}</strong><span>Actions</span></div>
          <div><strong>{total > 0 ? formatWorkspaceAmount(total, currency) : "Not available"}</strong><span>Disclosed value</span></div>
          <div><strong>{new Set(records.map((record) => record.firm_individual)).size}</strong><span>Firms / individuals</span></div>
        </div>

        <ExportAccountLine check />

        <div className="action-drawer__tools">
          <label>
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search these actions" />
          </label>
          <button type="button" disabled={!visible.length} onClick={() => void downloadCsv(visible, surface, regulator)}>
            <Download size={16} /> Export CSV
          </button>
          {onApplyFilter && (
            <button type="button" className="action-drawer__apply" onClick={onApplyFilter}>
              <Filter size={16} /> Apply as dashboard filter
            </button>
          )}
        </div>

        <div className="action-drawer__table-wrap">
          <table>
            <thead>
              <tr>
                <th><button type="button" onClick={() => chooseSort("firm")}>Firm / individual {sortKey === "firm" && (descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}</button></th>
                <th>Regulator</th>
                <th><button type="button" onClick={() => chooseSort("date")}>Date {sortKey === "date" && (descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}</button></th>
                <th>Breach type</th>
                <th><button type="button" onClick={() => chooseSort("amount")}>Amount {sortKey === "amount" && (descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}</button></th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((record) => {
                const reportedAmount = recordAmount(record, currency);
                const amountRecord = {
                  ...record,
                  amount: reportedAmount,
                  amount_disclosed: record.amount_disclosed ?? hasDisclosedAmount(record, reportedAmount),
                };
                return (
                  <tr key={`${record.id ?? record.fine_reference}-${record.date_issued}`}>
                    <td><button type="button" className="action-drawer__entity" onClick={() => openEvidence(buildFineRecordEvidence(record, "workspace_drawer", currency))}><strong>{displayFirmName(record.firm_individual)}</strong></button><small>{record.firm_category || "Sector not recorded"}</small></td>
                    <td><span className="action-drawer__regulator">{record.regulator}</span></td>
                    <td>{new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(record.date_issued))}</td>
                    <td>{record.breach_type ? formatBreachCategory(record.breach_type) : "Not classified"}</td>
                    <td><FineAmount record={amountRecord} currency={currency} /></td>
                    <td><button type="button" className="action-drawer__evidence" onClick={() => openEvidence(buildFineRecordEvidence(record, "workspace_drawer", currency))}><FileSearch size={13} /> View evidence</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {paged.length === 0 && <div className="action-drawer__empty">No actions match this search.</div>}
        </div>

        <footer className="action-drawer__footer">
          <span>Showing {paged.length ? (page - 1) * pageSize + 1 : 0}-{Math.min(page * pageSize, visible.length)} of {visible.length}</span>
          <div>
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
          </div>
          {onApplyFilter && <span className="action-drawer__filter-note"><Check size={14} /> Data opens first. Filtering is always explicit.</span>}
        </footer>
      </section>
    </div>
  );
}
