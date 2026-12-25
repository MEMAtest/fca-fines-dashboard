import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  ComposedChart,
  Line,
  Area,
} from "recharts";
import { fcaChartData } from "../data/fcaChartData.js";
import { formatCurrency } from "./chartKit.js";

// Color palette for charts
const COLORS = [
  "#0FA77D",
  "#6366F1",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#10B981",
  "#F97316",
  "#06B6D4",
];

function renderCategoryPercentLabel(props: {
  payload?: { category?: string };
  percent?: number;
}) {
  const category = props.payload?.category ?? "Other";
  const percent = props.percent ?? 0;
  return `${category.split("/")[0].trim()} (${(percent * 100).toFixed(0)}%)`;
}

/** One year of FCA fines, taken from the generated record file. */
export interface YearlyData {
  year: number;
  totalFines: number;
  totalAmount: number;
  avgFine: number;
  largestFine: { firm: string; amount: number; breach: string };
  monthlyData: Array<{ month: string; amount: number; count: number }>;
  breachData: Array<{ category: string; amount: number; count: number }>;
  topFirms: Array<{ firm: string; amount: number; breach: string }>;
}

export const yearlyFCAData: Record<number, YearlyData> = fcaChartData.yearly;

// Monthly Fines Bar Chart
interface MonthlyChartProps {
  data: Array<{ month: string; amount: number; count: number }>;
  year: number;
}

export function MonthlyFinesChart({ data, year }: MonthlyChartProps) {
  return (
    <div className="yearly-chart">
      <h4 className="yearly-chart-title">
        FCA Fines by Month - {year}
      </h4>
      <ResponsiveContainer width="100%" height={250}>
        <ComposedChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />
          <XAxis dataKey="month" tick={{ fill: "#6B7280", fontSize: 12 }} />
          <YAxis
            yAxisId="left"
            tickFormatter={(v) => formatCurrency(v)}
            tick={{ fill: "#6B7280", fontSize: 11 }}
            width={65}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#6B7280", fontSize: 11 }}
            width={40}
          />
          <Tooltip
            contentStyle={{
              background: "#1F2937",
              border: "none",
              borderRadius: "8px",
              color: "#fff",
            }}
            formatter={(value: number, name: string) => {
              if (name === "amount")
                return [formatCurrency(value), "Fine Amount"];
              return [value, "Fines"];
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="amount"
            fill="#0FA77D"
            radius={[4, 4, 0, 0]}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="count"
            stroke="#6366F1"
            strokeWidth={2}
            dot={{ fill: "#6366F1" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="yearly-chart-caption">
        Bars: amount fined. Line: number of fines.
      </p>
    </div>
  );
}

// Breach Category Pie Chart
interface BreachChartProps {
  data: Array<{ category: string; amount: number; count: number }>;
  year: number;
}

export function BreachCategoryChart({ data, year }: BreachChartProps) {
  const total = data.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="yearly-chart">
      <h4 className="yearly-chart-title">Fines by Main Theme - {year}</h4>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="category"
            cx="50%"
            cy="50%"
            outerRadius={90}
            innerRadius={50}
            label={renderCategoryPercentLabel}
            labelLine={{ stroke: "#94a3b8", strokeWidth: 1 }}
          >
            {data.map((_, index) => (
              <Cell
                key={`cell-${index}`}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: "#1F2937",
              border: "none",
              borderRadius: "8px",
              color: "#fff",
            }}
            formatter={(value: number) => [
              formatCurrency(value),
              "Total Fines",
            ]}
          />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value) => (
              <span style={{ color: "#6B7280", fontSize: "12px" }}>
                {value}
              </span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
      <p className="yearly-chart-caption">
        Total: {formatCurrency(total)} across{" "}
        {data.reduce((sum, item) => sum + item.count, 0)} fines. Each fine is counted under its main theme.
      </p>
    </div>
  );
}

// Top Firms Horizontal Bar Chart
interface TopFirmsChartProps {
  data: Array<{ firm: string; amount: number; breach: string }>;
  year: number;
}

export function TopFirmsChart({ data, year }: TopFirmsChartProps) {
  const chartData = data.slice(0, 5).map((item) => ({
    ...item,
    shortFirm:
      item.firm.length > 25 ? item.firm.substring(0, 25) + "..." : item.firm,
  }));

  return (
    <div className="yearly-chart">
      <h4 className="yearly-chart-title">Largest Fines by Firm - {year}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />
          <XAxis
            type="number"
            tickFormatter={(v) => formatCurrency(v)}
            tick={{ fill: "#6B7280", fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="shortFirm"
            tick={{ fill: "#6B7280", fontSize: 11 }}
            width={140}
          />
          <Tooltip
            contentStyle={{
              background: "#1F2937",
              border: "none",
              borderRadius: "8px",
              color: "#fff",
            }}
            formatter={(value: number, name: string, props: any) => [
              formatCurrency(value),
              `${props.payload.breach}`,
            ]}
          />
          <Bar dataKey="amount" fill="#6366F1" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Year-over-Year Comparison Chart
interface YoYComparisonProps {
  years: number[];
}

export function YearOverYearChart({ years }: YoYComparisonProps) {
  const data = years.map((year) => ({
    year: year.toString(),
    amount: yearlyFCAData[year]?.totalAmount || 0,
    count: yearlyFCAData[year]?.totalFines || 0,
    avgFine: yearlyFCAData[year]?.avgFine || 0,
  }));

  return (
    <div className="yearly-chart yearly-chart--wide">
      <h4 className="yearly-chart-title">
        FCA Enforcement Trend: {years[0]}-{years[years.length - 1]}
      </h4>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />
          <XAxis dataKey="year" tick={{ fill: "#6B7280", fontSize: 12 }} />
          <YAxis
            yAxisId="left"
            tickFormatter={(v) => formatCurrency(v)}
            tick={{ fill: "#6B7280", fontSize: 11 }}
            width={70}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#6B7280", fontSize: 11 }}
            width={45}
          />
          <Tooltip
            contentStyle={{
              background: "#1F2937",
              border: "none",
              borderRadius: "8px",
              color: "#fff",
            }}
            formatter={(value: number, name: string) => {
              if (name === "amount")
                return [formatCurrency(value), "Total Fines"];
              if (name === "avgFine")
                return [formatCurrency(value), "Average Fine"];
              return [value, "Actions"];
            }}
          />
          <Legend />
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="amount"
            fill="rgba(15, 167, 125, 0.2)"
            stroke="#0FA77D"
            strokeWidth={2}
            name="Total Fines"
          />
          <Bar
            yAxisId="right"
            dataKey="count"
            fill="#6366F1"
            radius={[4, 4, 0, 0]}
            name="Fines"
            opacity={0.8}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
