import { Waiting } from "../components/Waiting.js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchSectors } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import { plural } from "../utils/plural.js";
import type { SectorSummary } from "../types.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function Sectors() {
  useSEO({
    title: "FCA Fines by Sector | Banks, Insurance, Individuals and More",
    description:
      "FCA fines grouped by sector. See which types of firm receive the most penalties and open the cases behind each total.",
    keywords:
      "FCA fines by sector, FCA bank fines, FCA insurance fines, FCA fines individuals",
    canonicalPath: "/sectors",
    ogType: "website",
  });

  const [sectors, setSectors] = useState<SectorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetchSectors();
        if (!mounted) return;
        setSectors(res.data);
      } catch (e) {
        console.error(e);
        if (mounted) setError("Unable to load sectors. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const top = useMemo(() => sectors.slice(0, 12), [sectors]);

  return (
    <div className="hub-page">
      <div className="hub-container">
        <header className="hub-hero">
          <h1>FCA fines by sector</h1>
          <p>
            Fines imposed by the UK’s Financial Conduct Authority, grouped by
            type of firm. For other regulators, use the full fines search.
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
          <Waiting rows={6}>Loading sectors…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : (
          <div className="hub-grid">
            {top.map((s) => (
              <Link
                key={s.slug}
                to={`/sectors/${s.slug}`}
                className="hub-card hover-lift"
              >
                <div className="hub-card__meta">
                  <span className="hub-chip">{plural(s.fineCount, "fine")}</span>
                  <span className="hub-chip hub-chip--neutral">
                    {currency.format(s.totalAmount)}
                  </span>
                </div>
                <h3>{s.name}</h3>
                <p>
                  Open the {s.name} sector view with largest penalties and
                  trends.
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
