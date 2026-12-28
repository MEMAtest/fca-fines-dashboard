import { Waiting } from "../components/Waiting.js";
import { plural } from "../utils/plural.js";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchSector } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import type { SectorDetails } from "../types.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { formatBreachCategory } from "../utils/labelConversion.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

export function SectorHub() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<SectorDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sector = data?.sector ?? null;

  useSEO({
    title: sector
      ? `FCA Fines for ${sector.name} | Largest Penalties 2013-2026`
      : "FCA Fines by Sector",
    description: sector
      ? `FCA fines in the ${sector.name} sector: totals, most common breaches and the largest penalties.`
      : "FCA fines by sector since 2013.",
    keywords: sector
      ? `regulatory fines ${sector.name}, regulatory penalties ${sector.name}`
      : "regulatory fines by sector",
    canonicalPath: slug ? `/sectors/${slug}` : "/sectors",
    ogType: "website",
  });

  useEffect(() => {
    const sectorSlug = slug;
    if (typeof sectorSlug !== "string") return;
    const stableSectorSlug: string = sectorSlug;
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      setData(null);
      try {
        const res = await fetchSector(stableSectorSlug, 10, 10);
        if (!mounted) return;
        setData(res.data);
      } catch (e) {
        console.error(e);
        if (mounted) setError("Unable to load this sector. Please try again.");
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
    count: sector?.fineCount ?? 0,
    amount: sector?.totalAmount ?? 0,
  };
  const topPenalties = data?.topPenalties ?? [];
  const topBreaches = data?.topBreaches ?? [];

  if (!slug) {
    return (
      <div className="hub-page">
        <div className="hub-container">
          <p className="status">Missing sector.</p>
          <Link to="/sectors" className="btn btn-primary">
            Back
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="hub-page">
      <div className="hub-container">
        <header className="hub-hero">
          <h1>{sector ? sector.name : "Sector"}</h1>
          <p>
            {sector
              ? `Fines imposed by the UK’s Financial Conduct Authority in this sector, 2013-2026.`
              : "Loading sector..."}
          </p>
          <div className="hub-hero__actions">
            {sector && (
              <Link
                to={`/dashboard?year=0&firms=${encodeURIComponent(sector.name)}`}
                className="btn btn-primary"
              >
                View in Dashboard
              </Link>
            )}
            <Link to="/sectors" className="btn btn-ghost">
              All Sectors
            </Link>
          </div>
        </header>

        {loading ? (
          <Waiting rows={6}>Loading sector…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : !sector ? (
          <p className="status">Sector not found.</p>
        ) : (
          <>
            <div className="hub-card" style={{ marginBottom: "1rem" }}>
              <div className="hub-card__meta">
                <span className="hub-chip">{plural(totals.count, "fine")}</span>
                <span className="hub-chip hub-chip--neutral">
                  {currency.format(totals.amount)}
                </span>
              </div>
              <h3>At A Glance</h3>
              <p>
                Use dashboard filters to drill into years, breach categories,
                and the largest penalties within {sector.name}.
              </p>
            </div>

            <section className="hub-section">
              <h2>Top Breach Categories</h2>
              <table className="hub-table">
                <thead>
                  <tr>
                    <th>Breach</th>
                    <th>Actions</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {topBreaches.map((b) => (
                    <tr key={b.slug}>
                      <td>
                        <Link
                          className="hub-link"
                          to={`/dashboard?year=0&firms=${encodeURIComponent(sector.name)}&breaches=${encodeURIComponent(b.name)}`}
                        >
                          {formatBreachCategory(b.name)}
                        </Link>
                      </td>
                      <td>{b.fineCount}</td>
                      <td>{currency.format(b.totalAmount)}</td>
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
                      <td><EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "sector_hub")}>{r.firm_individual}</EvidenceTrigger></td>
                      <td>
                        {new Date(r.date_issued).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td>{currency.format(r.amount)}</td>
                      <td>
                        <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "sector_hub")}>View evidence</EvidenceTrigger>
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
