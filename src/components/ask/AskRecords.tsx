import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Download, ExternalLink, FileText, Search } from "lucide-react";
import { fetchJSON } from "../../api.js";
import { UNTHEMED, type Answer, type AskRecord } from "../../data/ask.js";
import { reasonFor } from "../../data/askReason.js";
import { count, fullDate, hasDate, money, type Behind } from "../../data/askInsights.js";
import { requireExportAccess } from "../../account/exportAccess.js";
import { csvCell, csvFooterRow } from "../../utils/csvFile.js";
import { saveCsvFile } from "../../utils/fileDownload.js";
import { formatBreachCategory, isActionTypeCategory, isThemeCategory } from "../../utils/labelConversion.js";
import { currentNoticeUrl } from "../../utils/sourceLinks.js";
import { InsightDialog } from "../insight/InsightDialog.js";
import { Waiting } from "../Waiting.js";
import { SelectField } from "../premium/Layout.js";
import { themeName } from "./askLabels.js";

const PAGE = 20;
const EXPORT = 100;
type Found = { n: number; records: AskRecord[] };

const link = (record: AskRecord) => (record.url && /^https?:\/\//i.test(record.url) ? String(currentNoticeUrl(record.url)) : "");
const outcome = (record: AskRecord) => {
  const actions = [...new Set((record.topics ?? []).filter(isActionTypeCategory).filter((code) => !/^(?:SEC_)?ENFORCEMENT(?:_ACTION)?$|^SUPERVISORY_|^SRO_/.test(code)).map(formatBreachCategory))];
  return [record.amount ? `Penalty of ${money(record.amount)}` : record.reason?.includes("still being appealed") ? "Fine under appeal" : "No amount in pounds on this record", ...actions.filter((name) => !/^Monetary (?:Penalty|Sanction)$/.test(name))].join(" · ");
};

export function RecordDetail({ record }: { record: AskRecord }) {
  const reason = reasonFor(record);
  const themes = [...new Set((record.topics ?? []).filter((code) => isThemeCategory(code) && code !== "OTHER").map(themeName))];
  const url = link(record);
  const raw = record.reason?.trim() ?? "";
  return (
    <article className="ask-case" aria-label={`${record.firm}, ${record.regulator}`}>
      <h3><FileText size={20} aria-hidden="true" />{record.firm}</h3>
      <p className="ask-case__meta">{record.regulator} · {fullDate(record.day)}</p>
      <h4>What happened</h4>
      <p>{reason || "This record gives the outcome but not the reason. The official notice has the detail."}</p>
      <h4>Regulatory outcome</h4>
      <p>{outcome(record)}</p>
      {record.warning && <p className="px-note">{record.warning}</p>}
      {themes.length > 0 && <><h4>Themes</h4><p>{themes.join(", ")}</p></>}
      <h4>Original publication</h4>
      {url ? <a className="px-link" href={url} target="_blank" rel="noopener noreferrer">Open the {record.regulator} source <ExternalLink size={15} aria-hidden="true" /></a> : <p>No source link is available for this record.</p>}
      {raw && raw !== reason && (
        <details><summary>Wording on the record</summary><p>{raw}{raw.length >= 900 ? "…" : ""}</p></details>
      )}
    </article>
  );
}

/** Every record behind an answer, or behind one bar of a chart, with its reason and source. */
export function AskRecords({ base, answer, scope, start, onClose }: { base: string; answer: Answer; scope: string; start: Behind; onClose: () => void }) {
  const [pick, setPick] = useState<Behind>(start);
  const [typed, type] = useState(start.find ?? "");
  const [page, turn] = useState(1);
  const [found, save] = useState<Found | "failed">();
  const [chosen, choose] = useState(0);
  const [reading, read] = useState(false);
  const [retry, again] = useState(0);
  const [saving, setSaving] = useState<"" | "busy" | "failed">("");
  const list = useRef<HTMLDivElement>(null);
  const narrow = (change: Behind) => { turn(1); setPick((now) => ({ ...now, ...change })); };
  useEffect(() => {
    if (typed.trim() === (pick.find ?? "")) return;
    const wait = setTimeout(() => narrow({ find: typed.trim() }), 350);
    return () => clearTimeout(wait);
  }, [typed]);
  const address = (limit: number, onPage: number) => {
    const query = new URLSearchParams(base);
    query.set("askRecords", "1");
    query.set("askLimit", String(limit));
    query.set("askPage", String(onPage));
    for (const [key, value] of [["askRegulator", pick.regulator], ["askOnYear", pick.year], ["askTheme", pick.theme], ["askSector", pick.sector], ["askName", pick.name], ["askFind", pick.find], ["askSort", pick.sort ?? "date"]] as const) if (value) query.set(key, value);
    return "/api/site/unified/search?" + query.toString();
  };
  const current = address(PAGE, page);
  useEffect(() => {
    const controller = new AbortController();
    save(undefined);
    choose(0);
    read(false);
    fetchJSON<Found>(current, { signal: controller.signal })
      .then((answer) => { if (!controller.signal.aborted) { save(answer); if (list.current) list.current.scrollTop = 0; } })
      .catch(() => { if (!controller.signal.aborted) save("failed"); });
    return () => controller.abort();
  }, [current, retry]);
  const ready = found && found !== "failed" ? found : undefined;
  const record = ready?.records[chosen];
  const narrowed = pick.regulator || pick.year || pick.theme || pick.sector || pick.name || pick.find;
  async function save100() {
    const grant = await requireExportAccess({ what: "ask records", format: "csv", rows: Math.min(ready?.n ?? 0, EXPORT) });
    if (!grant) return;
    setSaving("busy");
    try {
      const { n, records } = await fetchJSON<Found>(address(EXPORT, 1));
      const rows = [
        ["Date", "Name on the record", "Regulator", "Amount GBP", "What happened", "Themes", "Source"],
        ...records.map((item) => [hasDate(item.day) ? item.day.slice(0, 10) : "", item.firm, item.regulator, item.amount ?? "", reasonFor(item), (item.topics ?? []).filter(isThemeCategory).map(themeName).join("; "), link(item)]),
      ];
      const day = new Date().toISOString().slice(0, 10);
      saveCsvFile(grant, [...rows.map((row) => row.map(csvCell).join(",")), "", ...(n > records.length ? [csvCell(`The first ${records.length} of ${n.toLocaleString("en-GB")} matching records`)] : []), csvFooterRow("RegActions, from the regulators’ own publications", day, "https://regactions.com")].join("\r\n"), `regactions-records-${day}.csv`);
      setSaving("");
    } catch {
      setSaving("failed");
    }
  }
  const options = (items: string[], name = (value: string) => value) => items.map((value) => <option key={value} value={value}>{name(value)}</option>);
  const themes = answer.themes.map((item) => item.label);
  const pages = ready ? Math.ceil(ready.n / PAGE) : 1;
  return (
    <InsightDialog
      className="ask-window"
      title="Matching enforcement records"
      lead={scope}
      onClose={onClose}
      footer={
        <>
          <p className="px-note" role="status">{saving === "failed" ? "The export didn’t work. Please try again." : ready && ready.n > EXPORT ? `Exports hold up to ${EXPORT} records. Narrow the list to choose which.` : ""}</p>
          <button type="button" className="px-button" disabled={!ready?.n || saving === "busy"} aria-busy={saving === "busy"} onClick={() => void save100()}>
            {saving !== "busy" && <Download size={17} aria-hidden="true" />}{saving === "busy" ? "Preparing…" : ready && ready.n > EXPORT ? `Export first ${EXPORT}` : ready?.n ? `Export ${count(ready.n)}` : "Export"}
          </button>
          <button type="button" className="px-button px-button--primary" onClick={onClose}>Close</button>
        </>
      }
    >
      <div className="ask-window__filters">
        <label className="px-search"><Search size={18} aria-hidden="true" /><input type="text" value={typed} maxLength={120} onChange={(event) => type(event.target.value)} placeholder="Search within results…" aria-label="Search within results" /></label>
        <SelectField label="Regulator" value={pick.regulator ?? ""} onChange={(regulator) => narrow({ regulator })}><option value="">All regulators</option>{options(answer.regulators.map((item) => item.label))}</SelectField>
        <SelectField label="Year" value={pick.year ?? ""} onChange={(year) => narrow({ year })}><option value="">All years</option>{options(answer.years.map((item) => item.label).filter((year) => Number(year) > 1900))}</SelectField>
        <SelectField label="Theme" value={pick.theme ?? ""} onChange={(theme) => narrow({ theme })}><option value="">All themes</option>{options(themes, themeName)}{!!answer.unthemed && <option value={UNTHEMED}>{themeName(UNTHEMED)}</option>}</SelectField>
        {(answer.sectors ?? []).length > 1 && <SelectField label="Type of firm" value={pick.sector ?? ""} onChange={(sector) => narrow({ sector })}><option value="">All types</option>{options(answer.sectors!.map((item) => item.label))}</SelectField>}
        <SelectField label="Entity" value={pick.name ?? ""} onChange={(name) => narrow({ name })}><option value="">All entities</option>{options(answer.names.map((item) => item.label))}</SelectField>
        <SelectField label="Order" value={pick.sort ?? "date"} onChange={(sort) => narrow({ sort: sort as Behind["sort"] })}><option value="date">Newest first</option><option value="amount">Largest first</option></SelectField>
      </div>
      <p className="ask-window__count" role="status">
        {ready ? <><strong>{count(ready.n)}</strong>{narrowed ? ` of ${answer.n.toLocaleString("en-GB")}` : ""}</> : ""}
        {narrowed && <button type="button" className="px-link" onClick={() => { type(""); turn(1); setPick({ sort: pick.sort }); }}>Clear filters</button>}
      </p>
      {!found && <Waiting rows={9}>Loading the records…</Waiting>}
      {found === "failed" && <p className="px-empty">Couldn’t load these records. <button type="button" className="px-link" onClick={() => again((n) => n + 1)}>Try again</button></p>}
      {ready && !ready.n && <p className="px-empty">No records match those filters.</p>}
      {ready && ready.n > 0 && (
        <div className={`ask-window__split${reading ? " is-reading" : ""}`}>
          <div className="ask-window__list" ref={list}>
            <ul>
              {ready.records.map((item, index) => (
                <li key={item.regulator + item.id}>
                  <button type="button" aria-pressed={index === chosen} onClick={() => { choose(index); read(true); }}>
                    <span><strong>{item.firm}</strong><small>{item.regulator} · {fullDate(item.day)} · {item.amount ? money(item.amount) : item.reason?.includes("still being appealed") ? "Fine under appeal" : "No amount"}</small></span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {pages > 1 && (
              <div className="ask-window__pages">
                <button type="button" className="px-button px-button--small" disabled={page === 1} onClick={() => turn(page - 1)}>Previous</button>
                <span>Page {page} of {pages.toLocaleString("en-GB")}</span>
                <button type="button" className="px-button px-button--small" disabled={page >= pages} onClick={() => turn(page + 1)}>Next</button>
              </div>
            )}
          </div>
          <div className="ask-window__detail">
            <button type="button" className="px-button px-button--small ask-window__back" onClick={() => read(false)}><ArrowLeft size={16} aria-hidden="true" />Back to the list</button>
            {record && <RecordDetail record={record} />}
          </div>
        </div>
      )}
    </InsightDialog>
  );
}
