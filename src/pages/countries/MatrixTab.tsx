import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Cell, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { CountryFlag } from "../../components/CountryFlag.js";
import { BAND_COLOUR, BANDS_DESCENDING, RISK_BANDS } from "../../components/risk/riskBands.js";
import type { RiskBand } from "../../data/countryRiskScore.js";
import { currentBandFor } from "../../data/countryRiskV3.js";
import { pillarAverages, regionalAverages, type CountryIndexEntry } from "../../data/countryView.js";
import { countryPath } from "./data.js";

type Quadrant = "weak-high" | "strong-high" | "weak-low" | "strong-low";

const QUADRANTS: Array<{ id: Quadrant; label: string }> = [
  { id: "weak-high", label: "Weak controls, high exposure" },
  { id: "strong-high", label: "Strong controls, high exposure" },
  { id: "weak-low", label: "Weak controls, low exposure" },
  { id: "strong-low", label: "Strong controls, low exposure" },
];

// Only countries with enforcement coverage are placed. Elsewhere exposure is unknown, not zero.
function inQuadrant(entry: CountryIndexEntry, quadrant: Quadrant): boolean {
  if (!entry.hasEnforcement || entry.controlStrength === null) return false;
  const weak = entry.controlStrength < 5;
  const high = entry.enforcementExposure >= 5;
  return quadrant === `${weak ? "weak" : "strong"}-${high ? "high" : "low"}`;
}

function MatrixTip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="co-tip">
      <b>{point.name}</b>
      <span>Control {point.x.toFixed(1)} · Exposure {point.y.toFixed(1)}</span>
    </div>
  );
}

export function MatrixTab({ index }: { index: CountryIndexEntry[] }) {
  const [quadrant, setQuadrant] = useState<Quadrant>("weak-high");
  const covered = useMemo(() => index.filter((entry) => entry.hasEnforcement && entry.controlStrength !== null && entry.band !== null), [index]);
  const points = covered.map((entry) => ({ x: entry.controlStrength as number, y: entry.enforcementExposure, band: entry.band as RiskBand, name: entry.country.name }));
  const listed = covered.filter((entry) => inQuadrant(entry, quadrant));
  const regions = useMemo(() => [...regionalAverages()].sort((a, b) => b.avg - a.avg), []);
  const pillars = useMemo(() => pillarAverages(), []);
  const pillarRows = [
    { key: "effectiveness", label: "FATF effectiveness", value: pillars.effectiveness },
    { key: "safeguards", label: "Technical safeguards", value: pillars.safeguards },
    { key: "governance", label: "Governance and institutions", value: pillars.governance },
    { key: "stability", label: "Political stability", value: pillars.stability },
  ];

  return (
    <>
      <div className="co-ratings">
        <section className="px-panel" aria-labelledby="co-matrix-title">
          <h2 id="co-matrix-title">Control strength against enforcement exposure</h2>
          <p className="co-note">
            A view of the {points.length} jurisdictions with RegActions enforcement coverage. Neither measure changes the score.
            Other countries are not assessed here, which is not the same as zero exposure.
          </p>
          <div className="co-matrix" role="img" aria-label={`Scatter chart of ${points.length} jurisdictions. The same countries are listed by quadrant beside the chart.`}>
            <span className="co-matrix__y">Enforcement exposure</span>
            <ResponsiveContainer width="100%" height={380}>
              <ScatterChart margin={{ top: 10, right: 16, bottom: 6, left: -18 }}>
                <XAxis type="number" dataKey="x" domain={[0, 10]} tick={{ fontSize: 13 }} />
                <YAxis type="number" dataKey="y" domain={[0, 10]} tick={{ fontSize: 13 }} />
                <ReferenceLine x={5} stroke="#cbd5e1" />
                <ReferenceLine y={5} stroke="#cbd5e1" />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} content={<MatrixTip />} />
                <Scatter data={points} fillOpacity={0.85} isAnimationActive={false}>
                  {points.map((point) => <Cell key={point.name} fill={BAND_COLOUR[point.band]} />)}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            <span className="co-matrix__x">Control strength, weak to strong</span>
          </div>
          <ul className="co-key">
            {BANDS_DESCENDING.map((band) => <li key={band}><i className={`co-dot co-dot--${band}`} aria-hidden="true" />{RISK_BANDS[band].label}</li>)}
          </ul>
        </section>
        <section className="px-panel" aria-label="Countries by quadrant">
          <div className="co-quads">
            {QUADRANTS.map((item) => (
              <button key={item.id} type="button" aria-pressed={quadrant === item.id} onClick={() => setQuadrant(item.id)}>
                <b>{covered.filter((entry) => inQuadrant(entry, item.id)).length}</b>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          {listed.length === 0 ? <p className="px-empty">No countries in this group.</p> : (
            <ul className="co-quadlist">
              {listed.map((entry) => (
                <li key={entry.country.iso2}>
                  <Link to={countryPath(entry.country)}>
                    <CountryFlag iso2={entry.country.iso2} size="sm" />
                    <span>{entry.country.name}</span>
                    <b className={`risk-pill risk-pill--sm risk-pill--${entry.band}`}>{entry.score!.toFixed(1)}</b>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="co-halves">
        <section className="px-panel" aria-labelledby="co-regions-title">
          <h2 id="co-regions-title">Average score by region</h2>
          <ul className="co-meters">
            {regions.map((region) => (
              <li key={region.region}>
                <Link to={`/countries?tab=ratings&region=${encodeURIComponent(region.region)}`}>{region.region}</Link>
                <span className="co-meters__track" aria-hidden="true"><span className={`co-fill--${currentBandFor(Number(region.avg.toFixed(1)))}`} style={{ width: `${region.avg * 10}%` }} /></span>
                <b>{region.avg.toFixed(1)}</b>
              </li>
            ))}
          </ul>
        </section>
        <section className="px-panel" aria-labelledby="co-drivers-title">
          <h2 id="co-drivers-title">What drives global risk</h2>
          <p className="co-note">Average risk in each part of the score, 0 to 10, where it has been assessed.</p>
          <ul className="co-meters">
            {pillarRows.map((row) => (
              <li key={row.key}>
                <span>{row.label}</span>
                <span className="co-meters__track" aria-hidden="true"><span className="co-fill--plain" style={{ width: `${row.value * 10}%` }} /></span>
                <b>{row.value.toFixed(1)}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
