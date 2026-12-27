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
