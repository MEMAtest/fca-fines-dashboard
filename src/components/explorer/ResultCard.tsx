import type { MouseEvent } from "react";
import type { FineRecord } from "../../types.js";
import type { EvidenceCase } from "../../utils/evidenceCase.js";
import { describeFineAmount } from "../../utils/fineAmountLabel.js";
import { displayFirmName } from "../../utils/firmName.js";
import { formatRecordDate } from "../../utils/recordDate.js";
import { ControlMatches } from "../ControlMatches.js";
import { CountryFlag } from "../CountryFlag.js";
import { WatchFirmButton } from "../WatchFirmButton.js";
import { tidySummary } from "./caseFacts.js";

interface Props {
  record: FineRecord;
  evidence: EvidenceCase;
  inPack: boolean;
  onTogglePack: () => void;
  /** Shown in the side panel. Null when cards open a dialog instead. */
  current: boolean | null;
  onOpen: () => void;
}

export const officialNotice = (evidence: EvidenceCase) =>
  evidence.sourceStatus === "verified_publication" || evidence.sourceStatus === "verified_detail"
    ? evidence.directSourceUrl
    : null;

/** One case as a two-line row. The full story sits in the side panel or the evidence dialog. */
export function ResultCard({ record, evidence, inPack, onTogglePack, current, onOpen }: Props) {
  const name = displayFirmName(record.firm_individual);
  const { value: amount, state } = describeFineAmount(record);
  const tone = record.requires_amount_review ? "review" : state === "disclosed" ? "money" : "words";
  const openFromRow = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a, button, input, label, summary, details")) return;
    onOpen();
  };
  return (
    <article className={`explorer-row${current ? " is-current" : ""}`} onClick={openFromRow}>
      <label className="explorer-row__pick" title="Add to board pack">
        <input type="checkbox" checked={inPack} onChange={onTogglePack} />
        <span className="sr-only">Select {name}</span>
      </label>
      <div className="explorer-row__main">
        <div className="explorer-row__top">
          <h3>
            <button type="button" className="enforcement-explorer__entity" aria-current={current ? "true" : undefined} onClick={onOpen}>
              <strong>{name}</strong>
            </button>
          </h3>
          <span className={`explorer-row__amount is-${tone}`}>{amount}</span>
        </div>
        <p className="explorer-row__meta">
          {record.country_code ? <CountryFlag iso2={record.country_code} size="sm" /> : null}
          <span className="explorer-row__who" title={record.regulator_full_name}>
            <span className="sr-only">{record.country_name || record.country_code} </span>
            {record.regulator} · {formatRecordDate(record.date_issued)}
          </span>
          <span className="explorer-row__summary">{tidySummary(record.summary) || "No summary recorded"}</span>
        </p>
        {record.control_matches?.length ? <ControlMatches matches={record.control_matches} /> : null}
      </div>
      {current === null ? <WatchFirmButton firmName={name} variant="icon" className="explorer-row__watch" source="search_result" /> : null}
    </article>
  );
}
