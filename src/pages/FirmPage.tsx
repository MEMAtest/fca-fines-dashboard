import { firmSeo } from "../data/regulatorSeo.js";
import { fcaReviewFor } from "../data/fcaReviews.js";
import { Waiting } from "../components/Waiting.js";
import { plural } from "../utils/plural.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchFirm, isMissing } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import { NotFound, NOT_FOUND_SEO } from "./NotFound.js";
import type { FirmDetails } from "../types.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { getFcaFineCasePath } from "../utils/fcaFineCasePath.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function FirmPage() {
  const { slug } = useParams<{ slug: string }>();
  const [firm, setFirm] = useState<FirmDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const review = fcaReviewFor(firm?.latestDate);

  const dashboardUrl = useMemo(() => {
    if (!firm) return "/dashboard?year=0";
    return `/dashboard?year=0&search=${encodeURIComponent(firm.name)}&scope=firm`;
  }, [firm]);

  useSEO(missing ? NOT_FOUND_SEO : {
    title: firm
      ? firmSeo(firm).title
      : "Firm Enforcement History | Regulatory Penalties",
    description: firm
      ? firmSeo(firm).description
      : "Explore regulatory enforcement actions by firm or individual. View totals, largest penalties, and history.",
    keywords: firm
      ? `${firm.name} regulatory fines, enforcement actions ${firm.name}, penalties ${firm.name}, regulatory enforcement ${firm.name}`
      : "regulatory fines by firm, regulatory fines by individual",
    canonicalPath: firm?.slug
      ? `/firms/${firm.slug}`
      : slug
        ? `/firms/${slug}`
        : "/firms",
    ogType: "website",
  });

  useEffect(() => {
    const firmSlug = slug;
    if (typeof firmSlug !== "string") return;
    const stableFirmSlug: string = firmSlug;
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      setMissing(false);
      try {
        const res = await fetchFirm(stableFirmSlug, 250);
        if (!mounted) return;
        setFirm(res.data);
      } catch (e) {
        if (isMissing(e)) {
          if (mounted) setMissing(true);
          return;
        }
        console.error(e);
        if (mounted)
          setError("Unable to load this firm right now. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const breachSummary = useMemo(() => {
    if (!firm?.records?.length) return [];
    const map = new Map<
      string,
      { name: string; count: number; total: number }
    >();
    firm.records.forEach((r) => {
      const labels = r.breach_categories?.length
        ? r.breach_categories
        : ["Unclassified"];
      labels.forEach((label) => {
        const key = label || "Unclassified";
        const existing = map.get(key) || { name: key, count: 0, total: 0 };
        existing.count += 1;
        existing.total += Number(r.amount) || 0;
        map.set(key, existing);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [firm]);

  if (!slug) {
    return (
      <div className="hub-page">
        <div className="hub-container">
          <p className="status">Missing firm.</p>
          <Link to="/firms" className="btn btn-primary">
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
          <h1>{firm?.name || "Firm / Individual"}</h1>
          <p>
            {firm
              ? `Fines imposed on ${firm.name} by the UK’s Financial Conduct Authority, 2013-2026.`
              : "Loading enforcement history..."}
          </p>
          <div className="hub-hero__actions">
            <Link to={dashboardUrl} className="btn btn-primary">
              View In Dashboard
            </Link>
            <Link to="/firms" className="btn btn-ghost">
              All Firms
            </Link>
            {review && (
              <Link to={review.href} className="btn btn-ghost">
                {review.title.split(":")[0]}
              </Link>
            )}
          </div>
        </header>

        {loading ? (
          <Waiting rows={6}>Loading firm…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : !firm ? (
          <p className="status">Firm not found.</p>
        ) : (
          <>
            <div className="hub-card" style={{ marginBottom: "1rem" }}>
              <div className="hub-card__meta">
                <span className="hub-chip">{plural(firm.fineCount, "fine")}</span>
                <span className="hub-chip hub-chip--neutral">
                  {currency.format(firm.totalAmount)}
                </span>
                <span className="hub-chip hub-chip--neutral">
                  Largest: {currency.format(firm.maxFine)}
                </span>
                <span className="hub-chip hub-chip--neutral">
                  First: {formatDate(firm.earliestDate)}
                </span>
                <span className="hub-chip hub-chip--neutral">
                  Latest: {formatDate(firm.latestDate)}
                </span>
              </div>
              <h3>At A Glance</h3>
              <p>
                Open this entity in the dashboard to compare with peers, filter
                by year, and export records.
              </p>
            </div>

            {breachSummary.length > 0 && (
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
                    {breachSummary.map((b) => (
                      <tr key={b.name}>
                        <td>
                          <Link
                            className="hub-link"
                            to={`/dashboard?year=0&search=${encodeURIComponent(firm.name)}&scope=firm&breaches=${encodeURIComponent(b.name)}`}
                          >
                            {formatBreachCategory(b.name)}
                          </Link>
                        </td>
                        <td>{b.count}</td>
                        <td>{currency.format(b.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <section className="hub-section">
              <h2>Recent Enforcement Actions</h2>
              <table className="hub-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Amount</th>
                    <th className="hub-table__regulator">Regulator</th>
                    <th>Breach categories</th>
                    <th>Notice</th>
                  </tr>
                </thead>
                <tbody>
                  {firm.records.slice(0, 25).map((r) => (
                    <tr
                      key={`${r.fine_reference || ""}-${r.date_issued}-${r.amount}`}
                    >
                      <td>{getFcaFineCasePath(r) ? <Link className="hub-link" to={getFcaFineCasePath(r)!}>{formatDate(r.date_issued)}</Link> : <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "firm_hub")}>{formatDate(r.date_issued)}</EvidenceTrigger>}</td>
                      <td>{currency.format(r.amount)}</td>
                      <td className="hub-table__regulator">{r.regulator}</td>
                      <td>
                        {(r.breach_categories?.length
                          ? r.breach_categories
                          : ["Unclassified"]
                        ).map(formatBreachCategory).join(", ")}
                      </td>
                      <td>
                        <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "firm_hub")}>View evidence</EvidenceTrigger>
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
