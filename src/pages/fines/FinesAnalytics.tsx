import { Building2, CalendarRange, ChartColumn, ChartNoAxesColumn, CircleDollarSign, Clock, Gavel, Landmark, Layers, Scale, Trophy, UsersRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { UnifiedOverviewResponse } from "../../api.js";
import { RecordTable } from "../../components/FinesTables.js";
import { SectionTabs } from "../../components/SectionTabs.js";
import { ColumnChart } from "../../components/insight/ColumnChart.js";
import { RankedBars } from "../../components/premium/Charts.js";
import { Panel, StatStrip } from "../../components/premium/Layout.js";
import type { FineRecord } from "../../types.js";
import { formatMeasure, type Measure } from "../../utils/activitySummary.js";
import { displayFirmName } from "../../utils/firmName.js";
import { formatBreachCategory, isThemeCategory } from "../../utils/labelConversion.js";
import { formatWorkspaceActionCount, formatWorkspaceAmount, type WorkspaceBreakdown, type WorkspaceTrendPoint } from "../../utils/workspaceAnalytics.js";
import { MeasureSwitch } from "./FinesActivity.js";

export interface AnalyticsSelection { year?: number; month?: number; regulator?: string; theme?: string; sector?: string; firm?: string; amountBand?: string; minAmount?: number }

interface FinesAnalyticsProps {
  scope: string;
  /** No confirmed amount anywhere in this view: show counts only, never £0. */
  countOnly: boolean;
  figures: { total: number; count: number; median: string; largest: number; largestFirm: string; firms: number; p75: number; concentration: number };
  yearly: WorkspaceTrendPoint[];
  monthly: WorkspaceTrendPoint[];
  regulators: WorkspaceBreakdown[];
  themes: WorkspaceBreakdown[];
  sectors: WorkspaceBreakdown[];
  firms: WorkspaceBreakdown[];
  buckets: UnifiedOverviewResponse["distribution"];
  largest: FineRecord[];
  recent: FineRecord[];
  actionsPath: string;
  onSelect: (selection: AnalyticsSelection, title: string) => void;
  onLargest: () => void;
  onOpen: (record: FineRecord) => void;
}

/** Records whose date could not be read sit in 1900, and only a handful of cases predate 1990. */
const FIRST_YEAR = 1990;

export function FinesAnalytics({ scope, countOnly, figures, yearly, monthly, regulators, themes, sectors, firms, buckets, largest, recent, actionsPath, onSelect, onLargest, onOpen }: FinesAnalyticsProps) {
  const [picked, setMeasure] = useState<Measure>("amount");
  const measure = countOnly ? "count" : picked;
  const format = formatMeasure(measure);
  const other = (point: { count: number; amount: number }) => (measure === "amount" ? formatWorkspaceActionCount(point.count) : point.amount > 0 ? `${formatWorkspaceAmount(point.amount)} in fines` : undefined);
  const rank = (items: WorkspaceBreakdown[], limit = 8) => items.filter((item) => item[measure] > 0).sort((a, b) => b[measure] - a[measure]).slice(0, limit);
  const bars = (items: WorkspaceBreakdown[], name: (label: string) => string = (label) => label, limit = 8) => rank(items, limit).map((item) => ({ key: item.label, label: name(item.label), value: item[measure] }));
  const years = yearly.filter((point) => point.year >= FIRST_YEAR);
  const months = monthly.slice(-24);
  const word = measure === "amount" ? "Fines" : "Actions";

  return (
    <>
      <StatStrip
        label="Key figures"
        stats={[
          ...(countOnly ? [] : [{ key: "total", icon: CircleDollarSign, value: formatWorkspaceAmount(figures.total), label: `in fines, ${scope.toLowerCase()}` }]),
          { key: "count", icon: Gavel, value: figures.count.toLocaleString("en-GB"), label: "actions" },
          ...(countOnly ? [] : [{ key: "median", icon: Scale, value: figures.median, label: "typical fine", info: "The median: half of all fines are smaller than this and half are bigger." }]),
          { key: "firms", icon: UsersRound, value: figures.firms.toLocaleString("en-GB"), label: "firms and people" },
        ]}
      />
      <div className="fines-measure">
        <p>Showing <b>{scope.toLowerCase()}</b>. Select any bar to see its cases.</p>
        {!countOnly && <MeasureSwitch measure={measure} onChange={setMeasure} />}
      </div>
      <SectionTabs name="view" label="Analytics" tabs={[
        { id: "years", label: "By year and size", content: (
          <div className="px-grid">
                {years.length > 0 && (
                  <Panel className={countOnly ? undefined : "px-8"} icon={ChartNoAxesColumn} title={`${word} by year`} sub="Older years are thinner because fewer regulators published then.">
                    <ColumnChart
                      caption={`${word} by year`} format={format} height={275} labelEvery={years.length > 16 ? 4 : 1}
                      items={years.map((point) => ({ key: String(point.year), label: String(point.year), value: point[measure], detail: other(point) }))}
                      onSelect={(key) => onSelect({ year: Number(key) }, `${key} enforcement actions`)}
                    />
                  </Panel>
                )}
                {!countOnly && <Panel className="px-4" icon={ChartColumn} title="How big fines are" sub="Number of actions in each size">
                  <RankedBars label="Number of actions by size of fine" format={(value) => value.toLocaleString("en-GB")} items={buckets.map((bucket) => ({ key: bucket.key, label: bucket.key === "unknown" ? "No amount" : bucket.label, value: bucket.count }))}
                    onSelect={(key) => onSelect({ amountBand: key }, buckets.find((bucket) => bucket.key === key)?.label ?? key)} />
                  {figures.p75 > 0 && (
                    <p className="px-note fines-sizes">
                      Three quarters of fines are {formatWorkspaceAmount(figures.p75)} or less. The <button type="button" className="px-link" onClick={onLargest}>ten largest</button> make up {figures.concentration.toFixed(1)}% of the money.{" "}
                      <button type="button" className="px-link" onClick={() => onSelect({ minAmount: figures.p75 * 3 }, "Unusually large fines")}>See unusually large fines</button>
                    </p>
                  )}
                </Panel>}
          </div>
        ) },
        { id: "who", label: "Regulators, breaches and sectors", content: (
          <div className="px-grid">
                <Panel className="px-4" icon={Landmark} title={`${word} by regulator`}><RankedBars label={`${word} by regulator`} format={format} items={bars(regulators)} onSelect={(key) => onSelect({ regulator: key }, `${key} actions`)} /></Panel>
                <Panel className="px-4" icon={Scale} title={`${word} by breach type`} info="A case can appear under more than one type, so these do not add up to the total."><RankedBars label={`${word} by breach type`} format={format} items={bars(themes.filter((theme) => isThemeCategory(theme.label)), formatBreachCategory)} onSelect={(key) => onSelect({ theme: key }, formatBreachCategory(key))} /></Panel>
                <Panel className="px-4" icon={Layers} title={`${word} by sector`}>{!rank(sectors).length && <p className="px-empty">No sector is recorded for these cases.</p>}<RankedBars label={`${word} by sector`} format={format} items={bars(sectors)} onSelect={(key) => onSelect({ sector: key }, key)} /></Panel>
          </div>
        ) },
        ...(months.length > 1 ? [{ id: "months", label: "Month by month", content: (
          <Panel icon={CalendarRange} title={`${word}, month by month`} sub={`${months[0].label} to ${months[months.length - 1].label}`}>
            <ColumnChart
              caption={`${word} by month`} format={format} height={190} labelEvery={months.length > 12 ? 3 : 1}
              items={months.map((point) => ({ key: point.key, label: point.label, value: point[measure], detail: other(point) }))}
              onSelect={(key) => { const point = months.find((item) => item.key === key); if (point) onSelect({ year: point.year, month: point.month }, `${point.label} actions`); }}
            />
          </Panel>
        ) }] : []),
        { id: "firms", label: countOnly ? "Latest actions and firms" : "Largest fines and firms", content: (
          <div className="px-grid">
                {countOnly
                  ? <Panel className="px-7" icon={Clock} title="Latest actions" aside={<Link className="px-link" to={actionsPath}>View all</Link>}><RecordTable records={recent} onOpen={onOpen} /></Panel>
                  : <Panel className="px-7" icon={Trophy} title="Largest fines" sub="Including money firms were ordered to pay back"><RecordTable records={largest} onOpen={onOpen} /></Panel>}
                <Panel className="px-5" icon={Building2} title={measure === "amount" ? "Most fined firms" : "Firms with most actions"} sub="Added up across regulators"><RankedBars label="Firms" format={format} items={bars(firms, displayFirmName, 10)} onSelect={(key) => onSelect({ firm: key }, displayFirmName(key))} /></Panel>
          </div>
        ) },
      ]} />
    </>
  );
}
