import { Info, Layers } from "lucide-react";
import { formatDate } from "../data/countryView.js";
import type { CountryRiskContextCountry, CountryRiskContextEvidence } from "../data/countryRiskContext.js";
import { CountryRiskEvidencePopover } from "./CountryRiskEvidencePopover.js";

/**
 * Context evidence, weighted towards what we actually hold.
 *
 * Every one of the eight families used to get an identical card. For most
 * countries six of them read "Not available / Unavailable" followed by a
 * paragraph explaining that no dataset is checked in — six near-identical
 * paragraphs, in the same visual weight as the two families with real numbers.
 * A reviewer scanning the page met a wall of absence and had to hunt for the
 * evidence.
 *
 * The families we hold now lead, as cards. The rest collapse into one line
 * naming them, with the explanation given once. Nothing is hidden and the
 * wording still makes clear that absence of evidence is not absence of risk —
 * it just stops six blanks outweighing two facts.
 */

function ContextCard({ item }: { item: CountryRiskContextEvidence }) {
  return (
    <li className="cx-context__row">
      <div className="cx-context__row-main">
        <strong>{item.label}</strong>
      </div>
      <p className="cx-context__finding">{item.value?.label ?? "Not available"}</p>
      <div className="cx-context__row-meta">
        {item.source && (
          <a href={item.source.url} target="_blank" rel="noopener noreferrer">
            {item.source.provider} · {item.source.effectiveAt}
            {item.source.retrievedAt && " · Accessed " + item.source.retrievedAt.slice(0, 10)}
          </a>
        )}
        <CountryRiskEvidencePopover
          compact
          label={item.label}
          description={`${item.interpretation} This is context only and is not included in the headline country-risk score.`}
          value={item.value?.label ?? null}
          source={
            item.source
              ? {
                  name: item.source.provider,
                  url: item.source.url,
                  effectiveAt: item.source.effectiveAt,
                  checkedAt: item.source.retrievedAt,
                  note: item.limitation,
                }
              : null
          }
        />
      </div>
      <p className="cx-context__limitation">{item.limitation}</p>
    </li>
  );
}

export function CountryRiskContextPanel({ context }: { context: CountryRiskContextCountry }) {
  const available = context.factors.filter((item) => item.availability === "available");
  const missing = context.factors.filter((item) => item.availability !== "available");
  const notices = context.publications.filter((item) => ["eu", "notice", "fin"].includes(item.id));
  const other = context.publications.filter((item) => !notices.includes(item));

  return (
    <section className="cx-card cx-context" aria-labelledby="country-risk-context-heading">
      <div className="cx-context__head">
        <div>
          <span className="cx-card__eyebrow">
            <Layers size={12} /> Country research
          </span>
          <h2 id="country-risk-context-heading" className="cx-context__title">
            {context.country.name} · What to check
          </h2>
          <p className="cx-context__intro">
            The EU high-risk list can set a minimum score. The additional research here does not add points or replace customer screening.
          </p>
        </div>
        <span className="cx-context__badge">
          <Info size={12} /> Research checked {formatDate(context.asOf)}
        </span>
      </div>

      {notices.map((row) => (
        <div key={row.id} className="cx-context__notice">
          <strong>{row.title}</strong> · {row.finding} {row.limitation}{" "}
          <a href={row.url} target="_blank" rel="noopener noreferrer">
            {row.provider} · {row.date}
          </a>
        </div>
      ))}
      {other.length > 0 && (
        <details className="cx-context__sources">
          <summary>Reports and additional sources ({other.length})</summary>
          {other.map((row) => (
            <div key={row.id}>
              <a href={row.url} target="_blank" rel="noopener noreferrer">
                {row.title} · {row.finding}
              </a>
              <p>
                {row.provider}
                {row.date && " · " + row.date} · Accessed {row.checked}. {row.limitation}
              </p>
            </div>
          ))}
        </details>
      )}
      <details className="cx-context__sources">
        <summary>Financial crime and transparency ({available.length} topics)</summary>
        {available.length > 0 ? (
          <ul className="cx-context__grid">
            {available.map((item) => (
              <ContextCard item={item} key={item.factor} />
            ))}
          </ul>
        ) : (
          <p className="cx-context__empty">No additional evidence is available for this jurisdiction.</p>
        )}

        {missing.length > 0 && (
          <details className="cx-context__missing">
            <summary>
              <span>Not yet covered</span>
              <span className="cx-context__missing-list">
                {missing.map((item) => item.label.toLowerCase()).join(", ")}
              </span>
            </summary>
            <p>Missing data does not mean there is no risk.</p>
          </details>
        )}
        <p className="cx-context__intro">
          For reported incidents, see UNODC’s{" "}
          <a href="https://data.unodc.org/datareport/hom-victim">homicide statistics</a> and{" "}
          <a href="https://data.unodc.org/datareport/tip-victims">detected trafficking victims</a>. Detection
          varies by country. The <a href="https://www.itu.int/hub/publication/d-hdb-gci-01-2024/">ITU Global Cybersecurity Index</a> describes preparedness, not fraud losses.
        </p>
      </details>
    </section>
  );
}

export default CountryRiskContextPanel;
