import { ArrowRight, BookOpenCheck, ChartLine, ChevronRight, Clock, Landmark, ListFilter } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { UnifiedActivityResponse } from "../../api.js";
import { useMediaQuery } from "../../components/explorer/useMediaQuery.js";
import { SectionTabs } from "../../components/SectionTabs.js";
import { RecordTable } from "../../components/FinesTables.js";
import { IconTile, Panel } from "../../components/premium/Layout.js";
import { transformUnifiedRecord } from "../../hooks/useUnifiedData.js";
import type { FineRecord } from "../../types.js";
import { activityTotals, type Measure } from "../../utils/activitySummary.js";
import { hasFineAmount } from "../../utils/regulatorFigures.js";
import { formatWorkspaceActionCount, formatWorkspaceAmount } from "../../utils/workspaceAnalytics.js";
import { BreachPanel, FinesStats, MeasureSwitch, MonthlyPanel, periodWords, SectorPanel } from "./FinesActivity.js";
import { LargestActions } from "./LargestActions.js";

const THIS_YEAR = new Date().getUTCFullYear();

interface FinesOverviewProps {
  data: UnifiedActivityResponse | null;
  failed: boolean;
  years: number[];
  /** Everything on record under the same filters, whatever the period. */
  allTime: { count: number; total: number };
  recent: FineRecord[];
  query: string;
  onPeriod: (key: string, name: string) => void;
  onSector: (sector: string) => void;
  onGroup: (categories: readonly string[]) => void;
  onTheme: (theme: string) => void;
  onOpen: (record: FineRecord) => void;
}

export function FinesOverview({ data, failed, years, allTime, recent, query, onPeriod, onSector, onGroup, onTheme, onOpen }: FinesOverviewProps) {
  const [picked, setPicked] = useState<Measure | null>(null);
  const suffix = query ? `?${query}` : "";
  const totals = data ? activityTotals(data) : null;
  // Many regulators publish no amounts, so an amount chart would be empty for them.
  const measure = picked ?? (totals && totals.priced === 0 ? "count" : "amount");
  const nothing = totals?.count === 0;
  const largest = data?.largestActions.map((record) => transformUnifiedRecord(record, "GBP")).filter(hasFineAmount) ?? [];
  const priced = Boolean(totals?.priced);
  const phone = useMediaQuery("(max-width: 640px)");
  const latest = (
    <Panel icon={Clock} title="Latest enforcement actions" sub="Newest first. Select a case to see what happened."
      aside={<Link className="px-button px-button--small" to={`/fines/actions${suffix}`}>View all <ArrowRight size={16} aria-hidden="true" /></Link>}>
      <RecordTable records={recent} onOpen={onOpen} />
    </Panel>
  );

  return (
    <>
      {data && !nothing ? (
        <>
          <FinesStats data={data} years={years} />
          <div className="fines-measure">
            <p>Showing <b>{periodWords(data, years)}</b>.{" "}
              {years.length === 0 && <>On record in full: {allTime.total > 0 ? `${formatWorkspaceAmount(allTime.total)} from ` : ""}{formatWorkspaceActionCount(allTime.count)}. <Link className="px-link" to={`/fines/analytics${suffix}`}>See every year</Link></>}
            </p>
            {priced && <MeasureSwitch measure={measure} onChange={setPicked} />}
          </div>
          <SectionTabs name="view" label="Views of these fines" tabs={phone ? [
            { id: "month", label: "By month", content: <MonthlyPanel data={data} measure={measure} years={years} onSelect={onPeriod} /> },
            { id: "sector", label: "By sector", content: <SectorPanel data={data} measure={measure} onSelect={onSector} /> },
            { id: "subject", label: "Subjects", content: <BreachPanel data={data} measure={measure} onGroup={onGroup} onTheme={onTheme} /> },
            ...(priced ? [{ id: "largest", label: "Largest", content: <LargestActions records={largest} /> }] : []),
            { id: "latest", label: "Latest", content: latest },
          ] : [
            { id: "month", label: "When and which sector", content: (
              <div className="px-grid">
                <MonthlyPanel className="px-8" data={data} measure={measure} years={years} onSelect={onPeriod} />
                <SectorPanel className="px-4" data={data} measure={measure} onSelect={onSector} />
              </div>
            ) },
            { id: "subject", label: priced ? "Subjects and largest fines" : "Subjects", content: (
              <div className="px-grid">
                <BreachPanel className={priced ? "px-5" : undefined} data={data} measure={measure} onGroup={onGroup} onTheme={onTheme} />
                {priced && <LargestActions className="px-7" records={largest} />}
              </div>
            ) },
            { id: "latest", label: "Latest actions", content: latest },
          ]} />
            <nav className="px-panel px-panel--mint fines-further" aria-label="Go further">
              {[
                { to: `/fines/actions${suffix}`, icon: ListFilter, title: "Read the cases", about: "Every action that matches your filters" },
                { to: `/fines/analytics${suffix}`, icon: ChartLine, title: "See the long view", about: "Every year, regulator and firm" },
                { to: `/board-pack?from=${encodeURIComponent(`/fines${suffix}`)}&fromLabel=Fines%20workspace`, icon: BookOpenCheck, title: "Brief your board", about: "Turn this view into a paper" },
                { to: `/topics/fca-fines-${THIS_YEAR}`, icon: Landmark, title: `FCA fines in ${THIS_YEAR}`, about: "The UK regulator’s year so far" },
              ].map(({ to, icon, title, about }) => (
                <Link key={title} className="px-row" to={to}>
                  <IconTile icon={icon} /><span className="px-row__text"><strong>{title}</strong><span>{about}</span></span><ChevronRight size={18} aria-hidden="true" />
                </Link>
              ))}
            </nav>
        </>
      ) : failed ? (
        <Panel><p className="px-empty">The charts could not load. The latest actions are below. <button type="button" className="px-link" onClick={() => window.location.reload()}>Try again</button></p></Panel>
      ) : nothing ? (
        <Panel><p className="px-empty">Nothing was published in {periodWords(data!, years)} for these filters. There {allTime.count === 1 ? "is" : "are"} {formatWorkspaceActionCount(allTime.count)} on record from other years. <Link className="px-link" to={`/fines/analytics${suffix}`}>See every year</Link></p></Panel>
      ) : (
        <div className="px-grid" aria-busy="true"><div className="px-skeleton fines-skeleton--strip" /><div className="px-skeleton px-8" /><div className="px-skeleton px-4" /></div>
      )}

      {(!data || nothing) && latest}
    </>
  );
}
