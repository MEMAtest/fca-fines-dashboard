import { siteFetch } from "../utils/siteFetch.js";
import { useEffect, useMemo, useState } from "react";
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
import { PageWatchCard } from "../components/PageWatchCard.js";
import { buildHubModel, type HubModel } from "./countryHub/model.js";
import { HubHeader, HubLinks } from "./countryHub/HubHeader.js";
import { OverviewPanel } from "./countryHub/OverviewPanel.js";
import { DriversPanel } from "./countryHub/DriversPanel.js";
import { TreatmentPanel } from "./countryHub/TreatmentPanel.js";
import { EvidencePanel } from "./countryHub/EvidencePanel.js";
import { countrySeo } from "../data/pageSeo.js";
import { useSEO } from "../hooks/useSEO.js";
import { useProfileTabs, PROFILE_TABS } from "./countryHub/useProfileTabs.js";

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
  const { tab, openTab, go, onTabKey } = useProfileTabs(country?.iso2);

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
    overview: <OverviewPanel m={m} go={go} />,
    drivers: <DriversPanel m={m} go={go} />,
    treatment: <TreatmentPanel m={m} />,
    evidence: <EvidencePanel m={m} />,
  };

  return (
    <div className="px-page cp-page" key={country.iso2}>
      <HubHeader m={m} />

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
            onClick={() => openTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <HubLinks m={m} />

      {/* Every section stays in the page, so search engines, in-page search and print keep it. */}
      {PROFILE_TABS.map((item) => (
        <div
          key={item.id}
          id={`cp-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`cp-tab-${item.id}`}
          className="cp-panel"
          data-panel={item.id}
          hidden={tab !== item.id}
        >
          {panels[item.id]}
        </div>
      ))}

      <PageWatchCard path={`/countries/${countrySlug(country)}`} />

      <div className="cp-foot">
        <span data-print-asof={formatDate(view.lastPlenary)}>
          FATF status as of {formatDate(view.lastPlenary)} plenary: <strong>{m.statusHeading}</strong>
        </span>
        <a href={FATF_SOURCE_URL} target="_blank" rel="noopener noreferrer">FATF sources</a>
      </div>
    </div>
  );
}

export default CountryHub;
