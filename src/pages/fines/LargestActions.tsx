import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Gavel, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import type { FineRecord } from "../../types.js";
import { CountryFlag } from "../../components/CountryFlag.js";
import { useEvidenceModal } from "../../components/EvidenceModalProvider.js";
import { Panel } from "../../components/premium/Layout.js";
import { tidySummary } from "../../components/explorer/caseFacts.js";
import { buildFineRecordEvidence } from "../../utils/evidenceCase.js";
import { displayFirmName } from "../../utils/firmName.js";
import { formatBreachCategory, splitBreachCategories } from "../../utils/labelConversion.js";
import { formatRecordDate } from "../../utils/recordDate.js";
import { formatWorkspaceAmount } from "../../utils/workspaceAnalytics.js";

/** The biggest cases in the period, one at a time, largest first. */
export function LargestActions({ records, className }: { records: FineRecord[]; className?: string }) {
  const { openEvidence } = useEvidenceModal();
  const [index, setIndex] = useState(0);
  const first = records[0]?.id;
  useEffect(() => setIndex(0), [first]);
  const record = records[Math.min(index, records.length - 1)];
  if (!record) {
    return (
      <Panel icon={Gavel} title="Largest fines" className={className}>
        <p className="px-empty">No action in this period came with a published amount.</p>
      </Panel>
    );
  }
  const { theme } = splitBreachCategories(record.breach_categories);
  return (
    <Panel
      icon={Gavel} title="Largest fines" sub="Including money firms were ordered to pay back" className={`fines-largest ${className ?? ""}`}
      aside={records.length > 1 && (
        <div className="fines-largest__steps">
          <button type="button" className="px-button px-button--small" aria-label="Previous case" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={17} /></button>
          <span aria-live="polite">{index + 1} of {records.length}</span>
          <button type="button" className="px-button px-button--small" aria-label="Next case" disabled={index >= records.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={17} /></button>
        </div>
      )}
    >
      <h3>{displayFirmName(record.firm_individual)}</h3>
      <ul className="fines-largest__facts">
        <li>{record.country_code && <CountryFlag iso2={record.country_code} size="sm" />}{record.regulator}{record.country_name ? `, ${record.country_name}` : ""}</li>
        {theme && <li><Scale size={16} aria-hidden="true" />{formatBreachCategory(theme)}</li>}
        <li><CalendarDays size={16} aria-hidden="true" />{formatRecordDate(record.date_issued)}</li>
      </ul>
      <div className="fines-largest__body">
        <p className="fines-largest__amount"><span>Amount</span><b>{formatWorkspaceAmount(record.amount)}</b></p>
        <p className="fines-largest__summary">{tidySummary(record.summary) || "The regulator’s notice has the details."}</p>
      </div>
      <button type="button" className="px-button px-button--primary" onClick={() => openEvidence(buildFineRecordEvidence(record, "fines_drilldown"))}>Open case <ArrowRight size={17} aria-hidden="true" /></button>
      {records.length > 1 && (
        <ol className="fines-largest__next" aria-label="Other large cases">
          {records.map((item, position) => ({ item, position })).filter(({ position }) => position !== records.indexOf(record)).slice(0, 4).map(({ item, position }) => (
            <li key={item.id ?? position}>
              <button type="button" onClick={() => setIndex(position)}><span>{position + 1}</span><strong>{displayFirmName(item.firm_individual)}</strong><small>{item.regulator}</small><b>{formatWorkspaceAmount(item.amount)}</b></button>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
