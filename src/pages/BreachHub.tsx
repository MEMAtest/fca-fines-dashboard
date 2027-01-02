import { Waiting } from "../components/Waiting.js";
import { plural } from "../utils/plural.js";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchBreach, isMissing } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import { NotFound, NOT_FOUND_SEO } from "./NotFound.js";
import type { BreachDetails } from "../types.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { formatBreachCategory } from "../utils/labelConversion.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function BreachHub() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<BreachDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const category = data?.category ?? null;

  useSEO(missing ? NOT_FOUND_SEO : {
    title: category
      ? `${formatBreachCategory(category.name)} Enforcement Actions | Cases, Totals and Largest Penalties (2013-2026)`
      : "Enforcement Actions by Breach Category",
    description: category
      ? `Explore regulatory enforcement actions tagged ${formatBreachCategory(category.name)}. See totals, top firms and the largest penalties, and jump into the dashboard filters.`
      : "Explore regulatory fines by breach category. Jump into the dashboard with filters applied.",
    keywords: category
      ? `${formatBreachCategory(category.name)} regulatory fines, ${formatBreachCategory(category.name)} enforcement, breach category fines`
      : "regulatory fines breach category, market abuse fines, AML fines",
    canonicalPath: slug ? `/breaches/${slug}` : "/breaches",
    ogType: "website",
  });

  useEffect(() => {
    const breachSlug = slug;
    if (typeof breachSlug !== "string") return;
    const stableBreachSlug: string = breachSlug;
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      setMissing(false);
      setData(null);
      try {
        const res = await fetchBreach(stableBreachSlug, 10, 10);
        if (!mounted) return;
        setData(res.data);
      } catch (e) {
        if (isMissing(e)) {
          if (mounted) setMissing(true);
          return;
        }
        console.error(e);
        if (mounted) setError("Unable to load this topic. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const totals = {
    count: category?.fineCount ?? 0,
    amount: category?.totalAmount ?? 0,
  };
  const topPenalties = data?.topPenalties ?? [];
  const topFirms = data?.topFirms ?? [];
  const isCyberConcept = slug === "cyber-operational-resilience";

  if (!slug) {
    return (
      <div className="hub-page">
        <div className="hub-container">
          <p className="status">Missing category.</p>
          <Link to="/breaches" className="btn btn-primary">
            Back
          </Link>
        </div>
      </div>
    );
  }

  if (missing) return <NotFound />;

  return (
    <div className="hub-page">
      <div className="hub-container">
        <header className="hub-hero">
          <h1>{category ? formatBreachCategory(category.name) : "Breach Category"}</h1>
          <p>
            {category
              ? `A breakdown of regulatory enforcement actions tagged ${formatBreachCategory(category.name)} across 2013-2026.`
              : "Loading breach category..."}
          </p>
          <div className="hub-hero__actions">
            {category && (
              <Link
                to={isCyberConcept
                  ? "/search?q=cyber"
                  : `/dashboard?year=0&breaches=${encodeURIComponent(category.name)}`}
                className="btn btn-primary"
              >
                {isCyberConcept ? "View control search" : "View in Dashboard"}
              </Link>
            )}
            <Link to="/breaches" className="btn btn-ghost">
              All Breaches
            </Link>
          </div>
        </header>

        {loading ? (
          <Waiting rows={6}>Loading topic…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : !category ? (
          <p className="status">Topic not found.</p>
        ) : (
          <>
            <div className="hub-card" style={{ marginBottom: "1rem" }}>
              <div className="hub-card__meta">
                <span className="hub-chip">{plural(totals.count, "case")}</span>
                <span className="hub-chip hub-chip--neutral">
                  {currency.format(totals.amount)}
                </span>
              </div>
              <h3>At A Glance</h3>
              <p>
                Use the dashboard filter to explore timelines, compare years,
                and export results for {formatBreachCategory(category.name)} cases.
              </p>
            </div>

            <section className="hub-section">
              <h2>Top Firms and Individuals</h2>
              <table className="hub-table">
                <thead>
                  <tr>
                    <th>Entity</th>
                    <th>Actions</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {topFirms.map((row) => (
                    <tr key={row.slug}>
                      <td>
                        <Link
                          className="hub-link"
                          to={isCyberConcept
                            ? `/search?q=cyber&firmName=${encodeURIComponent(row.name)}`
                            : `/dashboard?search=${encodeURIComponent(row.name)}&scope=firm&year=0&breaches=${encodeURIComponent(category.name)}`}
                        >
                          {row.name}
                        </Link>
                      </td>
                      <td>{row.fineCount}</td>
                      <td>{currency.format(row.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="hub-section">
              <h2>Largest Penalties</h2>
              <table className="hub-table">
                <thead>
                  <tr>
                    <th>Entity</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Notice</th>
                  </tr>
                </thead>
                <tbody>
                  {topPenalties.map((r) => (
                    <tr
                      key={`${r.firm_individual}-${r.date_issued}-${r.amount}`}
                    >
                      <td><EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "breach_hub")}>{r.firm_individual}</EvidenceTrigger></td>
                      <td>
                        {new Date(r.date_issued).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td>{currency.format(r.amount)}</td>
                      <td>
                        <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "breach_hub")}>View evidence</EvidenceTrigger>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
