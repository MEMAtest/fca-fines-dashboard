import { siteFetch } from "../utils/siteFetch.js";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { countrySlug, getCountryBySlug } from "../data/countries.js";
import { FATF_SOURCE_URL } from "../data/fatfStatus.js";
import { buildCountryHubView, formatDate } from "../data/countryView.js";

import "../styles/premium.css";
import "../styles/country-hub.css";
import "./countryHub/answers.css";
import "../styles/country-profile.css";
import "../styles/country-profile-cards.css";
import "../styles/country-view.css";
import { buildHubModel, type HubModel } from "./countryHub/model.js";
import { HubHeader, HubLinks } from "./countryHub/HubHeader.js";
import { OverviewView } from "./countryHub/OverviewView.js";
import { DriversView } from "./countryHub/DriversView.js";
import { TreatmentView } from "./countryHub/TreatmentView.js";
import { EvidenceView } from "./countryHub/EvidenceView.js";
import { useChecklist } from "./countryHub/useChecklist.js";
import { usePrintReport } from "./countryHub/usePrintReport.js";
import { countrySeo } from "../data/pageSeo.js";
import { useSEO } from "../hooks/useSEO.js";
import { useProfileTabs, PROFILE_TABS } from "./countryHub/useProfileTabs.js";

const CountryDialogs = lazy(() => import("./countryHub/CountryDialogs.js"));

export function CountryHub() {
  const { slug } = useParams<{ slug: string }>();
  const country = slug ? getCountryBySlug(slug) : undefined;
  const view = useMemo(
    () => (country ? buildCountryHubView(country) : undefined),
    [country],
  );
  useSEO(country && view
    ? { ...countrySeo(view), canonicalPath: `/countries/${countrySlug(country)}`, ogType: "website" }
    : { title: "Country not found | RegActions", description: "We do not have a risk report for that country yet.", robots: "noindex, follow" });
  const [persistedScoreHistory, setPersistedScoreHistory] = useState<Array<{
    date: string;
    score: number;
    arithmetic?: string;
  }>>([]);
  useEffect(() => {
    if (!country) {
      setPersistedScoreHistory([]);
      return;
    }
    const controller = new AbortController();
    siteFetch("", `/api/site/country-risk/${country.iso2}?methodology=v3`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((payload: { history?: Array<{ completed_at?: string; score?: string | number; arithmetic?: string }> }) => {
        const history = (payload.history ?? [])
          .map((item) => ({
            date: item.completed_at ?? "",
            score: Number(item.score),
            arithmetic: item.arithmetic,
          }))
          .filter((item) => item.date && Number.isFinite(item.score))
          .sort((a, b) => a.date.localeCompare(b.date));
        setPersistedScoreHistory(history);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setPersistedScoreHistory([]);
      });
    return () => controller.abort();
  }, [country]);
  const { tab, view: part, go, onTabKey, detail, setDetail } = useProfileTabs(country?.iso2);
  const list = useChecklist(country?.iso2 ?? "");
  const PrintReport = usePrintReport();

  if (!country || !view) {
    return (
      <div className="country-hub">
        <div className="country-hub__notfound">
          <h1>Country not found</h1>
          <p>We don&rsquo;t have a risk report for that country yet.</p>
          <Link to="/countries" className="country-hub__back">
            <ArrowLeft size={16} /> All countries
          </Link>
        </div>
      </div>
    );
  }
  const m: HubModel = { ...buildHubModel(country, view, slug, persistedScoreHistory), country, view, slug };
  const panels = {
    overview: <OverviewView m={m} go={go} open={setDetail} />,
    drivers: <DriversView m={m} view={tab === "drivers" ? part : null} go={go} open={setDetail} />,
    treatment: <TreatmentView m={m} view={tab === "treatment" ? part : null} go={go} open={setDetail} list={list} />,
    evidence: <EvidenceView m={m} view={tab === "evidence" ? part : null} go={go} open={setDetail} active={tab === "evidence"} />,
  };

  return (
    <div className="px-page cp-page cv-page" key={country.iso2}>
      <HubHeader m={m} onWatch={() => setDetail({ kind: "watch", tab: "settings" })} onOwn={() => setDetail({ kind: "own" })} />

      <div className="px-tabs cp-tabs" role="tablist" aria-label="Report sections" onKeyDown={onTabKey}>
        {PROFILE_TABS.map((item) => (
          <button
            key={item.id}
            id={`cp-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`cp-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => go(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <HubLinks m={m} />

      {/* All four tabs stay in the page, so moving between them is instant and search engines see them. */}
      {PROFILE_TABS.map((item) => (
        <div
          key={item.id}
          id={`cp-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`cp-tab-${item.id}`}
          className="cp-panel cv-panel"
          data-panel={item.id}
          hidden={tab !== item.id}
        >
          {panels[item.id]}
        </div>
      ))}

      <div className="cp-foot">
        <span data-print-asof={formatDate(view.lastPlenary)}>
          FATF status as of {formatDate(view.lastPlenary)} plenary: <strong>{m.statusHeading}</strong>
        </span>
        <a href={FATF_SOURCE_URL} target="_blank" rel="noopener noreferrer">FATF sources</a>
      </div>

      {PrintReport && <PrintReport m={m} list={list} />}
      {detail && (
        <Suspense fallback={null}>
          <CountryDialogs detail={detail} m={m} go={go} open={setDetail} close={() => setDetail(null)} list={list} />
        </Suspense>
      )}
    </div>
  );
}

export default CountryHub;
