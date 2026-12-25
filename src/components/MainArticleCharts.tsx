/** Article charts. Every figure comes from the generated record file; none is typed in here. */
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { fcaChartData } from "../data/fcaChartData.js";
import { AmountBars, ChartFrame, TotalsChart, formatCurrency, tooltipStyle, type AmountBar } from "./chartKit.js";
import { BreachCategoryChart, MonthlyFinesChart, yearlyFCAData } from "./YearlyArticleCharts.js";

const SOURCE = "Source: RegActions record of FCA fines";
type Fine = { firm: string; amount: number; year: number; breach: string };
const bars = (rows: Fine[]): AmountBar[] => rows.map((row) => ({ label: row.firm.match(/\(([A-Z][a-z]+bank)\)/)?.[1] ?? row.firm, amount: row.amount, note: `${row.breach}, ${row.year}` }));
const total = (rows: Array<{ amount: number }>) => rows.reduce((sum, row) => sum + row.amount, 0);
const peak = <T extends { amount: number }>(rows: T[]) => rows.reduce((best, row) => (row.amount > best.amount ? row : best));
const allYears = Object.values(yearlyFCAData).map((row) => ({ year: String(row.year), amount: row.totalAmount, count: row.totalFines }));

export function Top20FinesChart() {
  const rows = fcaChartData.largest;
  return <AmountBars title="20 Largest FCA Fines" rows={bars(rows)} caption={`These 20 fines total ${formatCurrency(total(rows))}. ${SOURCE}.`} />;
}

export function AMLFinesChart() {
  return <AmountBars title="Largest FCA Fines for Anti-Money Laundering Failings" rows={bars(fcaChartData.amlLargest)} color="#EC4899" caption={`${SOURCE}. The NatWest fine was set by a court.`} />;
}

export function AMLTrendChart() {
  const best = peak(fcaChartData.amlByYear);
  return <TotalsChart title="FCA Anti-Money Laundering Fines by Year" data={fcaChartData.amlByYear} xKey="year" caption={`The highest year was ${best.year}, at ${formatCurrency(best.amount)}. ${SOURCE}.`} />;
}

export function BankFinesComparisonChart() {
  return (
    <AmountBars title="FCA Fines by Banking Group since 2013"
      rows={fcaChartData.banks.map((row) => ({ label: row.bank, amount: row.amount, note: `${row.count} ${row.count === 1 ? "fine" : "fines"}` }))}
      caption={`Totals add together fines on firms in the same group. ${SOURCE}.`} />
  );
}

export function AllYearsEnforcementChart() {
  const best = peak(allYears);
  return <TotalsChart title={`FCA Fines by Year: ${allYears[0].year} to ${allYears[allYears.length - 1].year}`} data={allYears} xKey="year" caption={`The highest year was ${best.year}, at ${formatCurrency(best.amount)}. ${SOURCE}.`} />;
}

export function Fines2025MonthlyChart() {
  return <MonthlyFinesChart data={yearlyFCAData[2025].monthlyData} year={2025} />;
}

export function Fines2025BreachChart() {
  return <BreachCategoryChart data={yearlyFCAData[2025].breachData} year={2025} />;
}

export function CumulativeFinesChart() {
  let running = 0;
  const data = allYears.map((row) => ({ year: row.year, amount: (running += row.amount) }));
  return (
    <ChartFrame title="FCA Fines Added Up since 2013" wide height={300} caption={`Total to the end of ${data[data.length - 1].year}: ${formatCurrency(running)}. ${SOURCE}.`}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />
        <XAxis dataKey="year" tick={{ fill: "#6B7280", fontSize: 11 }} />
        <YAxis tickFormatter={formatCurrency} tick={{ fill: "#6B7280", fontSize: 11 }} width={70} />
        <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#fff" }} labelStyle={{ color: "#fff" }} formatter={(value: number) => [formatCurrency(value), "Total so far"]} />
        <Bar dataKey="amount" fill="#0FA77D" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

export function IndividualVsFirmChart() {
  return (
    <ChartFrame title="FCA Fines on Individuals and Firms by Year" wide height={300} caption={`Counts fines only, not bans or public censures. ${SOURCE}.`}>
      <BarChart data={fcaChartData.peopleAndFirms}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />
        <XAxis dataKey="year" tick={{ fill: "#6B7280", fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#6B7280", fontSize: 11 }} width={40} />
        <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#fff" }} labelStyle={{ color: "#fff" }} />
        <Legend />
        <Bar dataKey="individuals" name="Individuals" fill="#0FA77D" radius={[4, 4, 0, 0]} />
        <Bar dataKey="firms" name="Firms" fill="#6366F1" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

export function TopIndividualFinesChart() {
  return <AmountBars title="Largest FCA Fines on Individuals" rows={bars(fcaChartData.peopleLargest)} caption={`${SOURCE}.`} />;
}

export function Jan2026EnforcementChart() {
  const rows = fcaChartData.january2026;
  return <AmountBars title="FCA Fines in January 2026" rows={bars(rows)} caption={`${rows.length} fines totalling ${formatCurrency(total(rows))}. ${SOURCE}.`} />;
}

export function HistoricalJanuaryChart() {
  return <TotalsChart title="FCA Fines in January, 2020 to 2026" data={fcaChartData.january} xKey="year" caption={`${SOURCE}.`} />;
}

export function HistoricalFebruaryChart() {
  return <TotalsChart title="FCA Fines in February, 2020 to 2026" data={fcaChartData.february} xKey="year" caption={`${SOURCE}.`} />;
}

export function Q1_2026_EnforcementChart() {
  return <TotalsChart title="FCA Fines in the First Quarter of 2026" data={fcaChartData.firstQuarter2026} xKey="month" caption={`${SOURCE}.`} />;
}

export function InsuranceFinesChart() {
  return <AmountBars title="Largest FCA Fines on Insurance Firms" rows={bars(fcaChartData.insuranceLargest)} caption={`Insurers, insurance brokers and firms fined over insurance sales. ${SOURCE}.`} />;
}

export function InsuranceTrendChart() {
  return <TotalsChart title="FCA Fines on Insurance Firms by Year" data={fcaChartData.insuranceByYear} xKey="year" caption={`${SOURCE}.`} />;
}
