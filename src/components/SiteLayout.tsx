import { Outlet, useLocation } from "react-router-dom";
import { SiteHeader } from "./SiteHeader.js";
import { SiteFooter } from "./SiteFooter.js";
import { useEffect } from "react";
import { EvidenceModalProvider } from "./EvidenceModalProvider.js";
import { PrintBrand, PrintSources } from "./PrintBrand.js";
import { PageProgress } from "./Waiting.js";
import { ScrollToTop } from "./ScrollToTop.js";
import { ExportAccessHost } from "../account/ExportAccessHost.js";
import { arrivalQuery, canonicalizeAnalyticsPath } from "../utils/analyticsPath.js";
import { startSiteActionTracking } from "../utils/siteActions.js";

/** How someone reached us is sent once, with the first page. */
let arrived = false;

function PageviewTracker() {
  const location = useLocation();

  useEffect(() => {
    if (!import.meta.env.PROD || navigator.webdriver) return;

    // Never include query params in analytics (can contain PII).
    const path = canonicalizeAnalyticsPath(location.pathname);
    const arrival = arrived ? "" : arrivalQuery(document.referrer, window.location);
    arrived = true;
    fetch("/api/pageview?path=" + encodeURIComponent(path) + arrival, {
      keepalive: true,
    }).catch(() => {});
  }, [location.pathname]);

  useEffect(() => (import.meta.env.PROD ? startSiteActionTracking() : undefined), []);

  return null;
}

export function SiteLayout() {
  return (
    <EvidenceModalProvider>
      <PageProgress />
      <PageviewTracker />
      <ScrollToTop />
      <SiteHeader />
      <PrintBrand />
      <main id="main-content">
        <Outlet />
      </main>
      <PrintSources />
      <SiteFooter />
      <ExportAccessHost />
    </EvidenceModalProvider>
  );
}
