import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const formatCurrency = (value: number): string => {
  if (value >= 1_000_000_000) return `£${(value / 1_000_000_000).toFixed(2)}bn`;
  if (value >= 1_000_000) return `£${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1_000) return `£${(value / 1_000).toFixed(0)}k`;
  return `£${value.toFixed(0)}`;
};

export const tooltipStyle = { background: "#1F2937", border: "none", borderRadius: "8px", color: "#fff" };
const tooltipText = { color: "#fff" };
const axis = (fontSize = 11) => ({ fill: "#6B7280", fontSize });
const grid = <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.3)" />;
const shorten = (name: string, length: number) => (name.length > length ? `${name.slice(0, length).trimEnd()}…` : name);

export function ChartFrame({ title, caption, wide, height, children }: {
  title: string; caption?: ReactNode; wide?: boolean; height: number; children: ReactNode;
}) {
  return (
    <div className={wide ? "yearly-chart yearly-chart--wide" : "yearly-chart"}>
      <h4 className="yearly-chart-title">{title}</h4>
      <ResponsiveContainer width="100%" height={height}>{children as never}</ResponsiveContainer>
      {caption && <p className="yearly-chart-caption">{caption}</p>}
    </div>
  );
}

export interface AmountBar { label: string; amount: number; note: string }

/** Ranked fines, one bar each. */
export function AmountBars({ title, caption, rows, wide = true, color = "#6366F1" }: {
  title: string; caption?: ReactNode; rows: AmountBar[]; wide?: boolean; color?: string;
}) {
  // Two fines on one firm must keep separate rows, so the axis runs on position and shows the name.
  const data = rows.map((row, index) => ({ ...row, key: `${index}` }));
  return (
    <ChartFrame title={title} caption={caption} wide={wide} height={Math.max(180, rows.length * 27 + 40)}>
      <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
        {grid}
        <XAxis type="number" tickFormatter={formatCurrency} tick={axis()} />
        <YAxis type="category" dataKey="key" tickFormatter={(key) => shorten(rows[Number(key)]?.label ?? "", 20)} tick={axis()} width={135} interval={0} />
        <Tooltip
          contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
          labelFormatter={(key) => rows[Number(key)]?.label ?? ""}
          formatter={(value: number, _name: string, item: { payload?: AmountBar }) => [formatCurrency(value), item.payload?.note ?? ""]}
        />
        <Bar dataKey="amount" fill={color} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

/** Total fined per period (bars) with the number of fines (line). */
export function TotalsChart({ title, caption, data, xKey }: {
  title: string; caption?: ReactNode; data: Array<{ year?: string; month?: string; amount: number; count: number }>; xKey: "year" | "month";
}) {
  return (
    <ChartFrame title={title} caption={caption} wide height={300}>
      <ComposedChart data={data}>
        {grid}
        <XAxis dataKey={xKey} tick={axis()} />
        <YAxis yAxisId="left" tickFormatter={formatCurrency} tick={axis()} width={70} />
        <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={axis()} width={40} />
        <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
          formatter={(value: number, name: string) => [name === "Total fined" ? formatCurrency(value) : value, name]} />
        <Legend />
        <Bar yAxisId="left" dataKey="amount" fill="#0FA77D" radius={[4, 4, 0, 0]} name="Total fined" />
        <Line yAxisId="right" type="monotone" dataKey="count" stroke="#6366F1" strokeWidth={2} dot={{ fill: "#6366F1" }} name="Number of fines" />
      </ComposedChart>
    </ChartFrame>
  );
}
