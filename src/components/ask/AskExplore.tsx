import { useEffect, useRef, useState, type FormEvent } from "react";
import { Building2, CalendarDays, FileText, Landmark, Layers, List, Search, Users } from "lucide-react";
import { UNTHEMED, type Answer, type Bucket } from "../../data/ask.js";
import { count, money, shortMoney, type Behind } from "../../data/askInsights.js";
import { themeName } from "./askLabels.js";
import { PUBLIC_REGULATOR_NAV_ITEMS } from "../../data/regulatorCoverage.js";
import { Segmented } from "../premium/Layout.js";
import { RankedBars } from "../premium/Charts.js";

export type View = "regulator" | "year" | "theme" | "sector" | "name";
type Metric = "n" | "total";

const TABS: { view: View; label: string; icon: typeof Landmark; question: string }[] = [
  { view: "regulator", label: "Regulator", icon: Landmark, question: "Which authorities took these actions?" },
  { view: "year", label: "Year", icon: CalendarDays, question: "When were they published, and how has activity changed?" },
  { view: "theme", label: "Themes", icon: Layers, question: "Which regulatory issues appear most often?" },
  { view: "sector", label: "Sectors", icon: Building2, question: "Which types of firm were involved?" },
  { view: "name", label: "Entities", icon: Users, question: "Which names appear on the records?" },
];
const regulatorName = (code: string) => {
  const known = PUBLIC_REGULATOR_NAV_ITEMS.find((item) => item.code === code);
  return known ? `${known.fullName} (${code})` : code;
};

/** One column a year, with quiet years left in so gaps are visible. */
function YearColumns({ years, metric, onSelect }: { years: Bucket[]; metric: Metric; onSelect: (year: string) => void }) {
  const known = new Map(years.map((item) => [Number(item.label), item]));
  const all = [...known.keys()];
  const from = Math.min(...all), to = Math.max(...all);
  const columns = Array.from({ length: to - from + 1 }, (_, index) => known.get(from + index) ?? { label: String(from + index), n: 0, total: 0 });
  const top = Math.max(...columns.map((item) => item[metric]), 1);
  const scroller = useRef<HTMLDivElement>(null);
  // The newest years are the ones people look for first.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [from, to]);
  const every = columns.length > 26 ? 5 : columns.length > 14 ? 2 : 1;
  return (
    <div className="ask-years" ref={scroller} role="group" aria-label={metric === "n" ? "Records by year" : "Disclosed amount by year"}>
      {columns.map((item, index) => {
        const value = metric === "n" ? item.n.toLocaleString("en-GB") : shortMoney(item.total);
        const words = `${item.label}: ${count(item.n)}${item.total ? ", " + money(item.total) : ""}`;
        return (
          <button key={item.label} type="button" disabled={!item.n} onClick={() => onSelect(item.label)} aria-label={words} title={words}>
            <span className="ask-years__track"><b>{item[metric] > 0 && columns.length <= 26 ? value : ""}</b><i style={{ height: `${item[metric] > 0 ? Math.max(2, (100 * item[metric]) / top) : 0}%` }} /></span>
            <small>{(columns.length - 1 - index) % every === 0 ? item.label : ""}</small>
          </button>
        );
      })}
    </div>
  );
}

export function AskExplore({ a, firm, byValue, view, onView, open }: { a: Answer; firm: string; byValue: boolean; view: View; onView: (view: View) => void; open: (pick: Behind) => void }) {
  const [chosen, setMetric] = useState<Metric>();
  useEffect(() => setMetric(undefined), [a, byValue]);
  const [all, showAll] = useState(false);
  useEffect(() => showAll(false), [view, a]);
  const [find, setFind] = useState("");
  const dated = a.years.filter((item) => Number(item.label) > 1900);
  const items: Record<View, Bucket[]> = { regulator: a.regulators, year: dated, theme: a.themes, sector: a.sectors ?? [], name: a.names };
  const tab = TABS.find((item) => item.view === view)!;
  const rows = items[view];
  // Two amounts are the least that can be compared.
  const comparable = rows.filter((item) => item.total > 0).length > 1;
  // Bars that are all the same length say nothing, so those open on the amounts.
  const level = rows.length > 1 && rows.every((item) => item.n === rows[0].n);
  const metric: Metric = chosen ?? (byValue || level ? "total" : "n");
  const using: Metric = metric === "total" && comparable ? "total" : "n";
  const sorted = [...rows].sort((x, y) => y[using] - x[using] || y.n - x.n);
  const shown = all ? sorted : sorted.slice(0, 7);
  const undated = a.n - dated.reduce((sum, item) => sum + item.n, 0);
  const label = (item: Bucket) => (view === "regulator" ? regulatorName(item.label) : view === "theme" ? themeName(item.label) : item.label || "Name not given");
  const search = (event: FormEvent) => {
    event.preventDefault();
    open(find.trim() ? { find: find.trim() } : {});
  };
  return (
    <section className="px-panel ask-explore" aria-labelledby="ask-explore-title">
      <h2 id="ask-explore-title">Explore the answer</h2>
      <p className="ask-lead">Look at these {a.n.toLocaleString("en-GB")} records from different angles.</p>
      <div className="ask-views" role="group" aria-label="Choose a view">
        {TABS.map(({ view: value, label: name, icon: Icon }) => (
          <button key={value} type="button" aria-pressed={view === value} onClick={() => onView(value)}>
            <Icon size={19} aria-hidden="true" />{name}
          </button>
        ))}
      </div>
      <div className="ask-chart" id="ask-breakdown" tabIndex={-1}>
        <div className="ask-chart__head">
          <div>
            <h3>{tab.question}</h3>
            {rows.length > 0 && <p>Select a bar to open the records behind it.</p>}
          </div>
          {rows.length > 0 && comparable && (
            <Segmented label="Measure" value={using} onChange={setMetric} options={[{ value: "n", label: "Records" }, { value: "total", label: "Amount" }]} />
          )}
        </div>
        {!rows.length ? (
          <p className="px-empty">{view === "theme" ? "The regulators did not state a subject on these records." : view === "year" ? "These records have no published date." : "No names are recorded."}</p>
        ) : view === "year" ? (
          <YearColumns years={dated} metric={using} onSelect={(year) => open({ year })} />
        ) : (
          <RankedBars
            label={tab.question}
            items={shown.map((item) => ({ key: item.label, label: label(item), value: item[using] }))}
            format={(value) => (using === "n" ? value.toLocaleString("en-GB") : value ? shortMoney(value) : "—")}
            max={sorted[0][using]}
            onSelect={(key) => open(view === "regulator" ? { regulator: key } : view === "theme" ? { theme: key } : view === "sector" ? { sector: key } : { name: key })}
          />
        )}
        {view !== "year" && sorted.length > 7 && (
          <button type="button" className="px-link" onClick={() => showAll(!all)}>{all ? "Show fewer" : `Show all ${sorted.length}`}</button>
        )}
        <p className="px-note">
          {using === "total" && <>Amounts in pounds, from the {count(a.priced)} that give{a.priced === 1 ? "s" : ""} one. </>}
          {!comparable && rows.length > 1 && "Too few records give an amount to compare by value. "}
          {view === "theme" && rows.length > 0 && "A record can have more than one theme. "}
          {view === "theme" && !!a.unthemed && <><button type="button" className="px-link" onClick={() => open({ theme: UNTHEMED })}>{count(a.unthemed)}</button> {a.unthemed === 1 ? "has" : "have"} no theme. </>}
          {view === "sector" && "Many regulators do not say what type of firm it was. "}
          {view === "name" && `Names are shown as written on each record. ${(a.nameCount ?? 0) > rows.length ? `These are the leading ${rows.length} of ${a.nameCount!.toLocaleString("en-GB")}. ` : ""}`}
          {view === "year" && undated > 0 && `${count(undated)} ${undated === 1 ? "has" : "have"} no date in the source.`}
        </p>
      </div>
      <form className="ask-strip" id="ask-records" tabIndex={-1} onSubmit={search}>
        <strong><FileText size={20} aria-hidden="true" />{count(a.n, "matching record")}</strong>
        <label className="px-search">
          <Search size={18} aria-hidden="true" />
          <input type="text" value={find} maxLength={120} onChange={(event) => setFind(event.target.value)} placeholder="Search these records…" aria-label="Search these records" />
        </label>
        <button type="submit" className="px-button px-button--primary"><List size={18} aria-hidden="true" />{find.trim() ? "Search" : "Open records"}</button>
      </form>
    </section>
  );
}
