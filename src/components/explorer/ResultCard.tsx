import type { MouseEvent } from "react";
import { ExternalLink } from "lucide-react";
import type { FineRecord } from "../../types.js";
import type { EvidenceCase } from "../../utils/evidenceCase.js";
import { describeFineAmount } from "../../utils/fineAmountLabel.js";
import { displayFirmName } from "../../utils/firmName.js";
import { formatRecordDate } from "../../utils/recordDate.js";
import { ControlMatches } from "../ControlMatches.js";
import { CountryFlag } from "../CountryFlag.js";
import { IconTile } from "../premium/Layout.js";
import { WatchFirmButton } from "../WatchFirmButton.js";
import { cardTags, iconOf, tidySummary } from "./caseFacts.js";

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

export function ResultCard({ record, evidence, inPack, onTogglePack, current, onOpen }: Props) {
  const name = displayFirmName(record.firm_individual);
  const { value: amount, state } = describeFineAmount(record);
  const tone = record.requires_amount_review ? "review" : state === "disclosed" ? "money" : "words";
  const notice = officialNotice(evidence);
  const tags = cardTags(record);
  const openFromCard = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a, button, input, label, summary, details")) return;
    onOpen();
  };
  return (
    <article className={`explorer-card${current ? " is-current" : ""}`} onClick={openFromCard}>
      <div className="explorer-card__lead">
        <IconTile icon={iconOf(record)} />
        <label className="explorer-card__pick" title="Add to board pack">
          <input type="checkbox" checked={inPack} onChange={onTogglePack} />
          <span className="sr-only">Select {name}</span>
        </label>
      </div>
      <div className="enforcement-explorer__entity-col">
        <h3>
          <button type="button" className="enforcement-explorer__entity" aria-current={current ? "true" : undefined} onClick={onOpen}>
            <strong>{name}</strong>
          </button>
        </h3>
        <div className="enforcement-explorer__case-facts" aria-label="Case facts">
          <span className={`explorer-card__amount is-${tone}`}>{amount}</span>
        </div>
        <p className="enforcement-explorer__case-summary">{tidySummary(record.summary) || "No summary recorded"}</p>
        {tags.length > 0 ? <ul className="explorer-card__tags">{tags.map((tag) => <li key={tag} className="px-tag">{tag}</li>)}</ul> : null}
        {record.control_matches?.length ? <ControlMatches matches={record.control_matches} /> : null}
      </div>
      <div className="explorer-card__side">
        {record.country_code ? (
          <span className="explorer-card__country">
            <CountryFlag iso2={record.country_code} size="sm" />
            {record.country_name || record.country_code}
          </span>
        ) : null}
        <span className="explorer-card__regulator" title={record.regulator_full_name}>{record.regulator}</span>
        <span>{formatRecordDate(record.date_issued)}</span>
        {notice ? <a className="px-link" href={notice} target="_blank" rel="noopener noreferrer">Official notice <ExternalLink size={13} aria-hidden="true" /></a> : null}
        {current === null ? <WatchFirmButton firmName={name} variant="text" source="search_result" /> : null}
      </div>
    </article>
  );
}
