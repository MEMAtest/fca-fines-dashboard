import { Waiting } from "../components/Waiting.js";
import { plural } from "../utils/plural.js";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchFines } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import { NotFound, NOT_FOUND_SEO } from "./NotFound.js";
import type { FineRecord } from "../types.js";
import { buildFineRecordEvidence } from "../utils/evidenceCase.js";
import { EvidenceTrigger } from "../components/EvidenceTrigger.js";
import { getFcaFineCasePath } from "../utils/fcaFineCasePath.js";
import { isFcaCourtOutcome } from "../data/fcaFineReportScope.js";
import { fcaYearReview, latestFcaMonthReview } from "../data/fcaReviews.js";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

function sumAmount(records: FineRecord[]) {
  return records.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
}

export function YearHub() {
  const { year: yearParam } = useParams<{ year: string }>();
  const year = Number(yearParam);

  const [records, setRecords] = useState<FineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // A year with no fines has no page, whether it was typed wrongly (1850) or has none yet (the first days of January).
  const missing = !(year > 0) || (!loading && !error && records.length === 0);

  useSEO(missing ? NOT_FOUND_SEO : {
    title: Number.isFinite(year)
      ? `FCA Fines ${year} | Complete List, Largest Penalties and Totals`
      : "FCA Fines by Year",
    description: Number.isFinite(year)
      ? `Every FCA fine issued in ${year}, with the total, the largest penalties and the firms and individuals fined.`
      : "FCA fines by year since 2013.",
    keywords: Number.isFinite(year)
      ? `FCA fines ${year}, FCA penalties ${year}, UK regulatory fines ${year}`
      : "FCA fines by year",
    canonicalPath: Number.isFinite(year) ? `/years/${year}` : "/years",
    ogType: "website",
  });

  useEffect(() => {
    if (!Number.isFinite(year)) return;
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const finesRes = await fetchFines(year);
        if (!mounted) return;
        setRecords(finesRes.data);
      } catch (e) {
        console.error(e);
        if (mounted) setError("Unable to load this year. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [year]);

  const totals = useMemo(
    // The FCA leaves fines set by a court out of its own total, and so do our articles.
    () => {
      const court = records.filter(isFcaCourtOutcome);
      const issued = records.filter((record) => !isFcaCourtOutcome(record));
      return { count: issued.length, amount: sumAmount(issued), court: court.length, courtAmount: sumAmount(court) };
    },
    [records],
  );
  const topPenalties = useMemo(
    () => [...records].sort((a, b) => b.amount - a.amount).slice(0, 10),
    [records],
  );
  const topFirms = useMemo(() => {
    const map = new Map<
      string,
      { firm: string; total: number; count: number }
    >();
    records.forEach((r) => {
      const key = r.firm_individual;
      const existing = map.get(key) || { firm: key, total: 0, count: 0 };
      existing.total += Number(r.amount) || 0;
      existing.count += 1;
      map.set(key, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [records]);

  const yearReview = fcaYearReview(year);
  const monthReview = Number.isFinite(year) ? latestFcaMonthReview(year) : null;

  if (!Number.isFinite(year)) {
    return (
      <div className="hub-page">
        <div className="hub-container">
          <p className="status">Invalid year.</p>
          <Link to="/years" className="btn btn-primary">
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
          <h1>FCA fines {year}</h1>
          <p>
            Totals and the largest penalties for fines the UK’s Financial
            Conduct Authority issued in {year}. For other regulators, use the
            full fines search.
          </p>
          <div className="hub-hero__actions">
            <Link
              to={`/fines?regulator=FCA&year=${encodeURIComponent(String(year))}`}
              className="btn btn-primary"
            >
              View {year} in Dashboard
            </Link>
            <Link to="/years" className="btn btn-ghost">
              All Years
            </Link>
            {yearReview && (
              <Link to={yearReview.href} className="btn btn-ghost">
                Read Annual Review
              </Link>
            )}
            {monthReview && (
              <Link to={monthReview.href} className="btn btn-ghost">
                {monthReview.title.split(":")[0]}
              </Link>
            )}
            {year === 2026 && (
              <Link to="/topics/fca-fines-2026" className="btn btn-ghost">
                FCA fines 2026 report
              </Link>
            )}
          </div>
        </header>

        {loading ? (
          <Waiting rows={6}>Loading year…</Waiting>
        ) : error ? (
          <p className="status">{error}</p>
        ) : (
          <>
            <div className="hub-card" style={{ marginBottom: "1rem" }}>
              <div className="hub-card__meta">
                <span className="hub-chip">
                  {plural(totals.count, "fine")}
                </span>
                <span className="hub-chip hub-chip--neutral">
                  {currency.format(totals.amount)}
                </span>
              </div>
              <h3>At A Glance</h3>
              <p>
                Largest penalties and top entities for {year}. Click into the
                dashboard to compare with other years.
                {totals.court > 0 && ` The tables also show ${plural(totals.court, "fine")} set by a court, worth ${currency.format(totals.courtAmount)}, which the FCA does not count as its own.`}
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
                    <tr key={row.firm}>
                      <td>
                        <Link
                          className="hub-link"
                          to={`/dashboard?year=${encodeURIComponent(String(year))}&search=${encodeURIComponent(row.firm)}&scope=firm`}
                        >
                          {row.firm}
                        </Link>
                      </td>
                      <td>{row.count}</td>
                      <td>{currency.format(row.total)}</td>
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
                      <td>{getFcaFineCasePath(r) ? <Link className="hub-link" to={getFcaFineCasePath(r)!}>{r.firm_individual}</Link> : <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "year_hub")}>{r.firm_individual}</EvidenceTrigger>}</td>
                      <td>
                        {new Date(r.date_issued).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td>{currency.format(r.amount)}</td>
                      <td>
                        <EvidenceTrigger className="hub-link hub-link--button" evidence={buildFineRecordEvidence(r, "year_hub")}>View evidence</EvidenceTrigger>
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
