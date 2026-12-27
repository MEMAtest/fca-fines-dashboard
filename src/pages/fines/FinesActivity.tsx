import { Banknote, Briefcase, ChartColumn, CircleDollarSign, Coins, Gavel, HandCoins, Landmark, Layers, PiggyBank, Scale, Shield, TrendingUp, type LucideIcon } from "lucide-react";
import type { UnifiedActivityResponse } from "../../api.js";
import { RankedBars, StackedColumns, Treemap } from "../../components/premium/Charts.js";
import { Panel, Segmented, StatStrip } from "../../components/premium/Layout.js";
import { THEME_GROUPS } from "../../data/themeGroups.js";
import { activityColumns, activityTotals, describeChange, formatMeasure, groupTotals, sectorRanking, shareOf, type Measure } from "../../utils/activitySummary.js";
import { formatBreachCategory, isActionTypeCategory } from "../../utils/labelConversion.js";
import { formatWorkspaceAmount } from "../../utils/workspaceAnalytics.js";

const SECTOR_ICONS: Record<string, LucideIcon> = {
  Banking: Landmark, Investments: TrendingUp, "Securities and capital markets": ChartColumn, Insurance: Shield,
  Payments: Banknote, "Fintech or payments": Banknote, "Credit and lending": HandCoins, "Currency exchange": Coins,
  Pensions: PiggyBank, "Accounting and audit": Scale, "Legal services": Scale,
};

/** "the last 12 months", "2025" or "2022 to 2024". */
export function periodWords(data: UnifiedActivityResponse, chosen: number[]) {
  if (chosen.length === 1) return String(chosen[0]);
  if (chosen.length > 1) return chosen.slice().sort().join(", ").replace(/, (\d+)$/, " and $1");
  return "the last 12 months";
}

export function MeasureSwitch({ measure, onChange }: { measure: Measure; onChange: (measure: Measure) => void }) {
  return (
    <Segmented<Measure>
      label="Show charts by"
      value={measure}
      onChange={onChange}
      options={[{ value: "amount", label: "Amount" }, { value: "count", label: "Number of actions" }]}
    />
  );
}

export function FinesStats({ data, years }: { data: UnifiedActivityResponse; years: number[] }) {
  const { count, priced, amount } = activityTotals(data);
  const before = data.period.previous;
  const wholeYear = data.period.to.endsWith("-12-31");
  const note = !before ? "" : years.length === 0 ? "than the 12 months before" : wholeYear ? `than in ${before.from.slice(0, 4)}` : `than by this day in ${before.from.slice(0, 4)}`;
  const change = (now: number, then: number | undefined) => {
    const words = then === undefined ? null : describeChange(now, then);
    return words && { ...words, note };
  };
  const words = periodWords(data, years);
  return (
    <StatStrip
      label={`Key figures for ${words}`}
      stats={[
        {
          key: "amount", icon: CircleDollarSign, value: priced ? formatWorkspaceAmount(amount) : "No amounts published",
          label: priced ? `in fines, ${words}` : words,
          info: `Fines and payment orders with a published amount, in pounds. ${priced.toLocaleString("en-GB")} of ${count.toLocaleString("en-GB")} actions came with one.`,
          change: priced ? change(amount, data.previous?.amount) : null,
        },
        {
          key: "count", icon: Gavel, value: count.toLocaleString("en-GB"), label: "published actions",
          info: "Fines, bans, warnings and other public action against a firm or person.",
          change: change(count, data.previous?.count),
        },
        { key: "regulators", icon: Landmark, value: data.regulators.toLocaleString("en-GB"), label: data.regulators === 1 ? "regulator acted" : "regulators acted" },
      ]}
    />
  );
}

export function MonthlyPanel({ data, measure, years, onSelect, className }: {
  data: UnifiedActivityResponse; measure: Measure; years: number[]; onSelect: (key: string, name: string) => void; className?: string;
}) {
  const columns = activityColumns(data, measure);
  const format = formatMeasure(measure);
  const byYear = data.period.grain === "year";
  const title = `${measure === "amount" ? "Fines" : "Actions"} by ${byYear ? "year" : "month"}`;
  return (
    <Panel
      icon={ChartColumn} title={title} className={className}
      sub={`Split by what the case was about. Select a ${byYear ? "year" : "month"} to see its cases.`}
      info="Each case is counted once, under its main subject. Some regulators do not say what a case was about."
    >
      <StackedColumns
        columns={columns} groups={[...THEME_GROUPS]} format={format} caption={`${title}, ${periodWords(data, years)}, split by subject`}
        formatAxis={(value) => (value === 0 ? "0" : format(value))}
        onSelect={(key) => onSelect(key, columns.find((column) => column.key === key)?.name ?? key)}
      />
    </Panel>
  );
}

export function SectorPanel({ data, measure, onSelect, className }: { data: UnifiedActivityResponse; measure: Measure; onSelect: (sector: string) => void; className?: string }) {
  const { items, total, unnamed } = sectorRanking(data, measure);
  const format = formatMeasure(measure);
  return (
    <Panel icon={Layers} title={measure === "amount" ? "Fines by sector" : "Actions by sector"} sub="Select a sector to filter the page." className={className}>
      {items.length > 0
        ? <RankedBars label="Sectors" format={format} onSelect={onSelect} items={items.map((item) => ({ key: item.label, label: item.label, value: item[measure], icon: SECTOR_ICONS[item.label] ?? Briefcase, pill: shareOf(item[measure], total) }))} />
        : <p className="px-empty">No sector is recorded for these cases.</p>}
      {unnamed > 0 && items.length > 0 && <p className="px-note">Another {format(unnamed)} ({shareOf(unnamed, total)}) {measure === "amount" ? "came from cases" : "are cases"} with no sector on record.</p>}
    </Panel>
  );
}

export function BreachPanel({ data, measure, onGroup, onTheme, className }: {
  data: UnifiedActivityResponse; measure: Measure; onGroup: (categories: readonly string[]) => void; onTheme: (theme: string) => void; className?: string;
}) {
  const totals = groupTotals(data);
  const known = totals.filter((group) => group.key !== "other");
  const missing = totals.find((group) => group.key === "other")?.[measure] ?? 0;
  const format = formatMeasure(measure);
  const themes = data.themes.filter((theme) => !isActionTypeCategory(theme.label) && !/^other/i.test(theme.label)).slice(0, 6);
  return (
    <Panel icon={Scale} title="What the cases were about" sub="Select a tile or a breach type to filter the page." className={className}>
      {known.some((group) => group[measure] > 0)
        ? <Treemap label="Subjects by share" onSelect={(key) => onGroup(known.find((group) => group.key === key)?.categories ?? [])} items={known.map((group) => ({ ...group, value: group[measure], detail: measure === "amount" ? format(group.amount) : `${format(group.count)} actions` }))} />
        : <p className="px-empty">No subject is recorded for these cases.</p>}
      {themes.length > 0 && (
        <div className="fines-themes" role="group" aria-label="Most common breach types">
          {themes.map((theme) => <button type="button" className="px-tag" key={theme.label} onClick={() => onTheme(theme.label)}>{formatBreachCategory(theme.label)}<b>{theme.count.toLocaleString("en-GB")}</b></button>)}
        </div>
      )}
      {missing > 0 && <p className="px-note">Percentages are of the cases with a stated subject. Not shown: {measure === "amount" ? format(missing) : `${format(missing)} actions`} where the regulator did not say what the case was about.</p>}
    </Panel>
  );
}
