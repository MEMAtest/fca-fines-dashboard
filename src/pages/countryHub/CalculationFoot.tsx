import type { CountryRiskV3Result } from "../../data/countryRiskV3.js";
import type { CountryRiskV3Calculation } from "../../data/countryRiskV3Presentation.js";

/** The totals row, plus the minimum when one set the published score. */
export function CalculationFoot({ calculation }: { calculation: CountryRiskV3Calculation }) {
  const { total, minimum } = calculation;
  return (
    <tfoot>
      <tr>
        <th scope="row">Underlying risk score</th>
        <td colSpan={3}>{total.toFixed(1)} / 10</td>
      </tr>
      {minimum && (
        <tr>
          <th scope="row">Published score (minimum: {minimum.reason})</th>
          <td colSpan={3}>{minimum.value.toFixed(1)} / 10</td>
        </tr>
      )}
    </tfoot>
  );
}

export function CalculationTable({ calculation, pillars, className = "cx-meth__calc" }: {
  className?: string;
  calculation: CountryRiskV3Calculation;
  pillars: CountryRiskV3Result["pillars"];
}) {
  return (
    <table className={className}>
      <thead>
        <tr><th scope="col">Pillar</th><th scope="col">Score</th><th scope="col">Weight</th><th scope="col">Adds</th></tr>
      </thead>
      <tbody>
        {calculation.rows.map((row) => {
          // Use the original weight, not the rounded percentage or one-decimal contribution.
          const points = row.score * pillars[row.key as keyof typeof pillars].appliedWeight;
          return (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td>{row.score.toFixed(1)}</td>
              <td>{row.weightPct}%</td>
              <td>{points.toFixed(3).replace(/0$/, "")}</td>
            </tr>
          );
        })}
      </tbody>
      <CalculationFoot calculation={calculation} />
    </table>
  );
}
