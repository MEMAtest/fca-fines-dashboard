import { useEffect, useMemo, useState } from "react";
import { Binoculars, Download, Scale, ShoppingBasket } from "lucide-react";
import { Link } from "react-router-dom";
import { useEvidenceBasket } from "../hooks/useEvidenceBasket.js";
import { useWorkspaceOverview } from "../hooks/useWorkspaceOverview.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import type { FineRecord } from "../types.js";
import { exportData } from "../utils/export.js";
import { requireExportAccess } from "../account/exportAccess.js";
import { formatRecordDate } from "../utils/recordDate.js";
import { useEvidenceModal } from "./EvidenceModalProvider.js";
import { CaseOverview } from "./explorer/CaseOverview.js";
import { CLEARED, ExplorerFilters } from "./explorer/ExplorerFilters.js";
import { ResultCard } from "./explorer/ResultCard.js";
import { SubjectSummary } from "./explorer/SubjectSummary.js";
import { useMediaQuery } from "./explorer/useMediaQuery.js";
import { describeResolvedScope, PAGE_SIZE, useExplorerSearch } from "./explorer/useExplorerSearch.js";
import { PageHead } from "./premium/Layout.js";
import { WorkspaceSaveMenu } from "./WorkspaceSaveMenu.js";
import "../styles/enforcement-explorer.css";
import "../styles/explorer-case.css";

export { describeResolvedScope, rememberCorrection, shouldAdoptLocationSearchParams } from "./explorer/useExplorerSearch.js";

async function exportCases(records: FineRecord[]) {
  const grant = await requireExportAccess({ what: "fines records", format: "csv", rows: records.length });
  if (grant) await exportData({ grant, filename: "regactions-enforcement-evidence", format: "csv", records });
}

const PHONE_FIRST = 10;

export function EnforcementExplorer() {
  const search = useExplorerSearch();
  const {
    q, sortBy, order, page, records, total, loading, error, correctionNotice, correctionWarning,
    controlIndexing, resolvedScope, selectedControlCodes, update, retry,
  } = search;
  const { openEvidence } = useEvidenceModal();
  const basket = useEvidenceBasket();
  const overview = useWorkspaceOverview({ currency: "GBP", includeSourceCheck: false });
  const wide = useMediaQuery("(min-width: 1024px)");
  const [queryDraft, setQueryDraft] = useState(q);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const phone = useMediaQuery("(max-width: 640px)");
  // On a phone half the page shows first. Pages stay the same size, so a shared link means the same cases.
  const [wholePage, setWholePage] = useState(false);
  useEffect(() => setWholePage(false), [records]);
  useEffect(() => setQueryDraft(q), [q]);

  const themeOptions = overview.data?.themes.map((item) => item.label) ?? [];
  const sectorOptions = overview.data?.sectors.map((item) => item.label) ?? [];
  const cases = useMemo(
    () => records.map((record) => ({ record, evidence: buildFineRecordEvidence(record, "enforcement_search") })),
    [records],
  );
  const current = cases.find((item) => item.evidence.id === currentId) ?? cases[0];
  const selectedOnPage = records.filter((record) => basket.contains(record.canonical_case_id ?? record.id ?? ""));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const ready = !loading && !error && records.length > 0;

  const togglePack = (item: (typeof cases)[number]) =>
    basket.contains(item.evidence.id) ? basket.remove(item.evidence.id) : basket.add(item.evidence);
  const goTo = (next: number) => {
    update({ page: next });
    window.scrollTo?.({ top: 0 });
  };

  return (
    <div className="px-page enforcement-explorer">
      <PageHead icon={Binoculars} title="Enforcement Explorer" lead="Find enforcement actions, see what went wrong and take the lessons.">
        <Link className="px-button" to="/compare-jurisdictions"><Scale size={18} aria-hidden="true" /> Compare</Link>
        <WorkspaceSaveMenu label="Enforcement Explorer" />
        <button className="px-button" type="button" onClick={() => void exportCases(selectedOnPage.length ? selectedOnPage : records)} disabled={!records.length} title={selectedOnPage.length ? "Exports the cases you ticked on this page" : "Exports the cases on this page"}>
          <Download size={18} aria-hidden="true" /> Export
        </button>
      </PageHead>

      <ExplorerFilters search={search} queryDraft={queryDraft} setQueryDraft={setQueryDraft} themeOptions={themeOptions} sectorOptions={sectorOptions} />

      {correctionNotice ? <p className="explorer-notice" role="status" aria-live="polite">{correctionNotice}</p> : null}
      {correctionWarning ? <p className="explorer-notice explorer-notice--warning" role="status" aria-live="polite">{correctionWarning}</p> : null}
      {selectedControlCodes.length && controlIndexing?.coveragePending ? <p className="explorer-notice" role="status">These matches are updated on a schedule{controlIndexing.indexedAsOf ? ` (last updated ${formatRecordDate(controlIndexing.indexedAsOf)})` : ""}; very recent cases may be missing.</p> : null}

      <div className="explorer-layout">
        <div className="explorer-list">
          <div className="explorer-summary">
            <div className="explorer-summary__count">
              <strong>{loading ? "Searching…" : error ? "Results unavailable" : `${total.toLocaleString("en-GB")} ${total === 1 ? "result" : "results"}`}</strong>
              <div aria-live="polite" aria-atomic="true">
                <span>{resolvedScope ? describeResolvedScope(resolvedScope) : loading ? "Updating…" : "Scope unavailable"}</span>
              </div>
              <small>These are the records we hold. A regulator may have taken action we have not recorded.</small>
            </div>
            {ready ? <SubjectSummary records={records} total={total} /> : null}
          </div>

          <div className="explorer-toolbar">
            <label>Sort by
              <select aria-label="Sort" value={`${sortBy}:${order}`} onChange={(event) => { const [nextSort, nextOrder] = event.target.value.split(":"); update({ sort: nextSort, order: nextOrder }); }}>
                {q.trim() || sortBy === "relevance" ? <option value="relevance:desc">Best match</option> : null}
                <option value="date_issued:desc">Newest first</option>
                <option value="date_issued:asc">Oldest first</option>
                <option value="amount_gbp:desc">Largest fine</option>
                <option value="firm_individual:asc">Firm A-Z</option>
              </select>
            </label>
            <button type="button" className="px-button px-button--small" onClick={() => cases.forEach((item) => basket.add(item.evidence))} disabled={!ready}>
              <ShoppingBasket size={16} aria-hidden="true" /> Add page to pack
            </button>
            {basket.items.length > 0
              ? <Link className="px-link" to="/board-pack?from=%2Fsearch&fromLabel=Enforcement+Explorer">{basket.items.length} selected for Board Pack</Link>
              : null}
          </div>

          {error ? (
            <div className="explorer-state" role="alert">
              <h2>We could not load these cases</h2>
              <p>{error} This is a loading problem, not an empty record.</p>
              <button type="button" className="px-button px-button--primary" onClick={retry}>Try again</button>
            </div>
          ) : loading ? (
            <div className="explorer-loading" role="status">
              <span className="sr-only">Loading enforcement evidence...</span>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((key) => <div key={key} className="explorer-skeleton explorer-skeleton--card" aria-hidden="true"><span><i /><i /></span></div>)}
            </div>
          ) : records.length === 0 ? (
            <div className="explorer-state">
              <h2>No actions match these filters</h2>
              <p>Widen the date range, clear a regulator or remove the amount limits to see more.</p>
              {search.hasActiveFilters ? <button type="button" className="px-button px-button--primary" onClick={() => { setQueryDraft(""); update(CLEARED); }}>Show all actions</button> : null}
            </div>
          ) : (
            <section className="enforcement-explorer__results" aria-label="Enforcement results">
              {(phone && !wholePage ? cases.slice(0, PHONE_FIRST) : cases).map((item) => (
                <ResultCard
                  key={item.evidence.id}
                  record={item.record}
                  evidence={item.evidence}
                  inPack={basket.contains(item.evidence.id)}
                  onTogglePack={() => togglePack(item)}
                  current={wide ? item.evidence.id === current?.evidence.id : null}
                  onOpen={() => (wide ? setCurrentId(item.evidence.id) : openEvidence(item.evidence))}
                />
              ))}
              {phone && !wholePage && cases.length > PHONE_FIRST ? (
                <button type="button" className="px-button enforcement-explorer__rest" onClick={() => setWholePage(true)}>
                  Show {cases.length - PHONE_FIRST} more on this page
                </button>
              ) : null}
            </section>
          )}

          {pages > 1 && !error ? (
            <nav className="explorer-pagination" aria-label="Results pages">
              <button type="button" className="px-button px-button--small" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous</button>
              <span>Page {page} of {pages.toLocaleString("en-GB")}</span>
              <button type="button" className="px-button px-button--small" disabled={page >= pages} onClick={() => goTo(page + 1)}>Next</button>
            </nav>
          ) : null}
        </div>

        {wide ? (
          <div className="explorer-side">
            {ready && current ? (
              <CaseOverview
                key={current.evidence.id}
                record={current.record}
                evidence={current.evidence}
                inPack={basket.contains(current.evidence.id)}
                onTogglePack={() => togglePack(current)}
                onOpenFull={() => openEvidence(current.evidence)}
              />
            ) : loading ? (
              <div className="case-overview" aria-hidden="true"><div className="explorer-skeleton explorer-skeleton--panel"><i /><i /><i /><i /></div></div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
