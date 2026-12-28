import { Waiting } from "../components/Waiting.js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchYears } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import { plural } from "../utils/plural.js";
import type { YearSummary } from "../types.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function Years() {
  useSEO({
    title: "FCA Fines by Year | Annual Totals 2013-2026",
    description:
      "FCA fines by year since 2013. Compare the number and value of penalties, then open a year to see every fine.",
    keywords:
      "FCA fines by year, FCA fines 2026, FCA fines 2025, UK regulatory fines by year",
    canonicalPath: "/years",
    ogType: "website",
  });

  const [years, setYears] = useState<YearSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetchYears();
        if (!mounted) return;
        setYears(res.data);
      } catch (e) {
        console.error(e);
        if (mounted)
          setError("Unable to load yearly summaries. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const top = useMemo(() => years.slice(0, 18), [years]);

  return (
    <div className="hub-page">
      <div className="hub-container">
        <header className="hub-hero">
          <h1>FCA fines by year</h1>
          <p>
            Yearly totals for fines imposed by the UK’s Financial Conduct
            Authority. For other regulators, use the full fines search.
          </p>
          <div className="hub-hero__actions">
            <Link to="/fines?year=0" className="btn btn-primary">
              See all fines
            </Link>
            <Link to="/topics" className="btn btn-ghost">
              Back to topics
            </Link>
          </div>
        </header>

        {loading ? (
          <Waiting rows={6}>Loading years…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : (
          <div className="hub-grid">
            {top.map((y) => (
              <Link
                key={y.year}
                to={`/years/${y.year}`}
                className="hub-card hover-lift"
              >
                <div className="hub-card__meta">
                  <span className="hub-chip">{plural(y.fineCount, "fine")}</span>
                  <span className="hub-chip hub-chip--neutral">
                    {currency.format(y.totalAmount)}
                  </span>
                </div>
                <h3>{y.year}</h3>
                <p>
                  Open the full {y.year} list, largest penalties, and year-level
                  patterns.
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
