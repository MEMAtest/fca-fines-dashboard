import { useState } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { FineRecord } from "../types.js";
import { formatRecordDate } from "../utils/recordDate.js";
import { trackEvent } from "../utils/analytics.js";
import { getFcaFineCasePath } from "../utils/fcaFineCasePath.js";
import { displayFirmName } from "../utils/firmName.js";
import { formatBreachCategory, splitBreachCategories, THEME_NOT_RECORDED } from "../utils/labelConversion.js";
import { getRecordThemes } from "../utils/workspaceAnalytics.js";
import { CaseSummary } from "./CaseSummary.js";
import { FineAmount, actionLabel } from "./FineAmount.js";
import { OutcomeBadge } from "./OutcomeBadge.js";

/**
 * The enforcement table, with rows that open in place.
 *
 * The plain five-column table was the weakest part of the most important page:
 * it showed what happened but never why it mattered, and the only way to see
 * more was a side drawer that covered the list you were reading. Expanding
 * inline keeps the row in context, which is what you want when you are working
 * down a list looking for the one that matters.
 *
 * Action and Theme come from splitBreachCategories, not from breach_type —
 * that field holds the raw notice headline and parsing it would be guesswork.
 * A record without an action code falls back to its outcome; one without a
 * subject says so in words, never a bare dash.
 */
function EnforcementRow({
  record,
  themeFilter,
  peerCount,
  expanded,
  onToggle,
  onCompare,
}: {
  record: FineRecord;
  themeFilter?: string;
  peerCount: number;
  expanded: boolean;
  onToggle: () => void;
  onCompare: (theme: string) => void;
}) {
  const { action, theme } = splitBreachCategories(record.breach_categories, themeFilter);
  const casePath = getFcaFineCasePath(record);
  const sourceUrl = record.official_publication_url || record.final_notice_url || record.source_url || null;
  return (
    <>
      <tr
        className={`workspace-table__row${expanded ? " workspace-table__row--open" : ""}`}
        onClick={onToggle}
      >
        <td>
          <ChevronRight size={13} className={`workspace-table__chevron${expanded ? " workspace-table__chevron--open" : ""}`} aria-hidden="true" />
          {/* The whole row answers a click; this is the control for a keyboard or screen reader. */}
          <button type="button" className="workspace-table__open" aria-expanded={expanded} onClick={(event) => { event.stopPropagation(); onToggle(); }}><strong>{displayFirmName(record.firm_individual)}</strong></button>
        </td>
        <td>{action ? formatBreachCategory(action) : actionLabel(record)}</td>
        <td><span className="workspace-tag">{record.regulator}</span></td>
        <td>{theme ? formatBreachCategory(theme) : THEME_NOT_RECORDED}</td>
        <td><div className="workspace-outcome"><OutcomeBadge record={record} /><FineAmount record={record} /></div></td>
        <td className="workspace-table__date">{formatRecordDate(record.date_issued)}</td>
      </tr>
      {expanded && (
        <tr className="workspace-table__detail-row">
          <td colSpan={6}>
            <div className="workspace-detail">
              <div className="workspace-detail__summary"><CaseSummary text={record.summary??""} regulator={record.regulator??""}/></div>
              <div className="workspace-detail__chips">
                {getRecordThemes(record).slice(0, 4).map((value) => (
                  <span className="workspace-tag" key={value}>{formatBreachCategory(value)}</span>
                ))}
              </div>
              {theme && peerCount > 0 && (
                <p className="workspace-detail__peers">
                  {peerCount.toLocaleString("en-GB")} other loaded {peerCount === 1 ? "action on this page shares" : "actions on this page share"} the {formatBreachCategory(theme)} theme.
                </p>
              )}
              <div className="workspace-detail__actions">
                {casePath && <Link to={casePath} onClick={(event) => event.stopPropagation()}>View action</Link>}
                {sourceUrl && (
                  <a href={sourceUrl} target="_blank" rel="noopener noreferrer" onClick={(event) => { event.stopPropagation(); trackEvent("official_source_opened", { surface: "fines_workspace", regulator: record.regulator, source_status: record.source_link_status ?? "official_unverified" }); }}>
                    Official source <ExternalLink size={11} />
                  </a>
                )}
                {theme && (
                  <button type="button" onClick={(event) => { event.stopPropagation(); onCompare(theme); }}>
                    Compare similar cases
                  </button>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function EnforcementTable({
  records,
  limit = 100,
  themeFilter,
  themeCounts,
  onCompare,
}: {
  records: FineRecord[];
  limit?: number;
  themeFilter?: string;
  themeCounts: Map<string, number>;
  onCompare: (theme: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <table className="workspace-table workspace-table--enforcement">
      <thead>
        <tr><th>Entity</th><th>Action</th><th>Regulator</th><th>Theme</th><th>Outcome</th><th>Date</th></tr>
      </thead>
      <tbody>
        {records.slice(0, limit).map((record) => {
          const rowId = `${record.id ?? record.fine_reference}-${record.date_issued}`;
          const { theme } = splitBreachCategories(record.breach_categories, themeFilter);
          // Peers exclude the record itself, and are only ever counted across
          // what this view has loaded — never presented as a global figure.
          const peerCount = theme ? Math.max(0, (themeCounts.get(theme) ?? 0) - 1) : 0;
          return (
            <EnforcementRow
              key={rowId}
              record={record}
              themeFilter={themeFilter}
              peerCount={peerCount}
              expanded={openId === rowId}
              onToggle={() => setOpenId(openId === rowId ? null : rowId)}
              onCompare={onCompare}
            />
          );
        })}
      </tbody>
    </table>
  );
}

export function RecordTable({ records, onOpen, limit = 8 }: { records: FineRecord[]; onOpen: (record: FineRecord) => void; limit?: number }) {
  return (
    <table className="workspace-table">
      <thead><tr><th>Date</th><th>Firm / individual</th><th>Regulator</th><th>Theme</th><th>Action</th><th>Fine</th></tr></thead>
      <tbody>
        {records.slice(0, limit).map((record) => (
          <tr key={`${record.id ?? record.fine_reference}-${record.date_issued}`} onClick={() => onOpen(record)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(record); }}>
            <td>{formatRecordDate(record.date_issued)}</td>
            <td><strong>{displayFirmName(record.firm_individual)}</strong>{getFcaFineCasePath(record) ? <> <Link to={getFcaFineCasePath(record)!} onClick={(event) => event.stopPropagation()} aria-label={`Open ${record.firm_individual} FCA fine case`} className="workspace-table__case">Case page</Link></> : null}</td>
            <td><span className="workspace-tag">{record.regulator}</span></td>
            <td>{(({ theme }) => theme ? formatBreachCategory(theme) : THEME_NOT_RECORDED)(splitBreachCategories(record.breach_categories))}</td>
            <td>{actionLabel(record)}</td>
            <td><FineAmount record={record} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
