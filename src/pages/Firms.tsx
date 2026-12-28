import { Waiting } from "../components/Waiting.js";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownUp, Building2, CaseSensitive, Search } from "lucide-react";
import { fetchFirms } from "../api.js";
import { useSEO } from "../hooks/useSEO.js";
import type { FirmSummary } from "../types.js";
import { PageHead, SelectField } from "../components/premium/Layout.js";
import { Pager, pageFrom } from "../components/premium/Pager.js";
import { FIRM_PAGE_SIZE, FIRM_SORTS, firmLetters, listFirms, type FirmSort } from "./firmsList.js";
import "../styles/premium.css";
import "../styles/firms.css";

const currency = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function Firms() {
  useSEO({
    title:
      "Biggest FCA Fines by Firm and Individual | 2013-2026",
    description:
      "The firms and individuals with the largest FCA fines since 2013. Open a name to see its total, its largest penalty and every fine.",
    keywords:
      "biggest FCA fines by firm, largest FCA fines, FCA fines individuals, FCA penalties by firm",
    canonicalPath: "/firms",
    ogType: "website",
  });

  const [firms, setFirms] = useState<FirmSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const letter = params.get("letter") ?? "";
  const sortParam = params.get("sort");
  const sort: FirmSort = FIRM_SORTS.some((item) => item.value === sortParam) ? (sortParam as FirmSort) : "total";
  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchFirms(250);
        if (!mounted) return;
        setFirms(res.data);
      } catch (e) {
        console.error(e);
        if (mounted)
          setError("Unable to load firms right now. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const ranks = useMemo(() => new Map(firms.map((firm, index) => [firm.slug, index + 1])), [firms]);
  const letters = useMemo(() => firmLetters(firms), [firms]);
  const filtered = useMemo(() => listFirms(firms, { query, letter, sort }), [firms, query, letter, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / FIRM_PAGE_SIZE));
  const page = pageFrom(params.get("page"), pages);
  const shown = filtered.slice((page - 1) * FIRM_PAGE_SIZE, page * FIRM_PAGE_SIZE);

  // Changing what is listed always goes back to the first page.
  const set = (key: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      return next;
    }, { replace: true });

  return (
    <div className="px-page firms-page">
      <PageHead icon={Building2} title="Biggest FCA fines by firm and individual" lead="Everyone fined by the UK’s Financial Conduct Authority since 2013, ranked by total. For other regulators, use the full fines search.">
        <Link to="/fines?year=0" className="px-button px-button--primary">See all fines</Link>
        <Link to="/topics" className="px-button">Back to topics</Link>
      </PageHead>

      <div className="px-filters">
        <label className="px-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => set("q", e.target.value)} placeholder="Search firms and individuals..." aria-label="Search firms and individuals" />
        </label>
        <SelectField icon={CaseSensitive} label="Starts with" value={letter} onChange={(value) => set("letter", value)}>
          <option value="">Any</option>
          {letters.map((item) => <option key={item} value={item}>{item}</option>)}
        </SelectField>
        <SelectField icon={ArrowDownUp} label="Sort by" value={sort} onChange={(value) => set("sort", value === "total" ? "" : value)}>
          {FIRM_SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </SelectField>
      </div>

      {loading ? (
        <Waiting shape="panel">Loading firms…</Waiting>
      ) : error ? (
        <p className="px-empty" role="alert">{error}</p>
      ) : (
        <section aria-label="Firms and individuals">
          <p className="px-note" role="status">{filtered.length.toLocaleString("en-GB")} {filtered.length === 1 ? "result" : "results"}</p>
          {shown.length ? (
            <table className="px-table firms-table">
              <thead>
                <tr>
                  <th scope="col" title="Rank by total">Rank</th>
                  <th scope="col">Firm or individual</th>
                  <th scope="col" className="is-number">Fines</th>
                  <th scope="col" className="is-number">Latest</th>
                  <th scope="col" className="is-number">Total</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((firm) => (
                  <tr key={firm.slug}>
                    <td className="firms-table__rank">{ranks.get(firm.slug)}</td>
                    <td className="firms-table__name"><Link className="px-link" to={`/firms/${firm.slug}`}>{firm.name}</Link></td>
                    <td className="is-number firms-table__count">{firm.fineCount}<span> {firm.fineCount === 1 ? "fine" : "fines"}</span></td>
                    <td className="is-number firms-table__date">{formatDate(firm.latestDate)}</td>
                    <td className="is-number firms-table__total">{currency.format(firm.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-empty">No name matches. Try fewer letters or another spelling.</p>
          )}
          <Pager page={page} pages={pages} label="Firm list pages" />
        </section>
      )}
    </div>
  );
}
