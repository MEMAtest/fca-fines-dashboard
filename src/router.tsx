import { Waiting } from "./components/Waiting.js";
import {
  createBrowserRouter,
  RouterProvider,
  useRouteError,
  Link,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";
import { lazy, Suspense, type ComponentType } from "react";
import { DashboardSkeleton } from "./components/LoadingSkeletons.js";
import { SiteLayout } from "./components/SiteLayout.js";
import { isMissingFile, pageLoaded, reloadForNewRelease } from "./utils/newRelease.js";

const BoardPackShared = lazy(() =>
  import("./pages/BoardPackShared.js").then((module) => ({ default: module.BoardPackShared })),
);

/**
 * Redirect the legacy dashboard entry point to the Fines Command Centre.
 */
function DashboardRedirect() {
  const location = useLocation();
  return <Navigate to={`/fines${location.search}`} replace />;
}

function RegulatorDashboardRedirect() {
  const location = useLocation();
  const { regulatorCode = "fca" } = useParams();
  return <Navigate to={`/regulators/${regulatorCode}/analytics${location.search}`} replace />;
}

function RouteErrorBoundary() {
  const error = useRouteError();
  const updated = isMissingFile(error);
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: "1.5rem", marginBottom: "0.75rem" }}>
        {updated ? "This page has just been updated" : "Something went wrong"}
      </h1>
      <p
        style={{ color: "#64748b", marginBottom: "1.5rem", maxWidth: "480px" }}
      >
        {updated ? "Load it again to see the new version." : "This page couldn’t be shown. Loading it again may help."}
      </p>
      <button type="button" style={{ marginBottom: "1rem", padding: "0.7rem 1.25rem", border: 0, borderRadius: "8px", background: "#0f766e", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }} onClick={() => window.location.reload()}>
        Load the page again
      </button>
      <Link
        to="/"
        style={{
          color: "var(--primary-500, #3b82f6)",
          textDecoration: "underline",
        }}
      >
        Return to homepage
      </Link>
    </div>
  );
}

type LazyPageModule = { default: ComponentType<any> };

function lazyPage(loader: () => Promise<LazyPageModule>) {
  return lazy(async () => {
    try {
      const module = await loader();
      pageLoaded();
      return module;
    } catch (error) {
      if (isMissingFile(error) && reloadForNewRelease()) await new Promise<never>(() => {});
      throw error;
    }
  });
}

// Lazy load pages for code splitting
const Homepage = lazyPage(() =>
  import("./pages/Homepage.js").then((module) => ({
    default: module.Homepage,
  })),
);
const Topics = lazyPage(() =>
  import("./pages/Topics.js").then((module) => ({ default: module.Topics })),
);
const TopicCluster = lazyPage(() =>
  import("./pages/TopicCluster.js").then((module) => ({
    default: module.TopicCluster,
  })),
);
const Breaches = lazyPage(() =>
  import("./pages/Breaches.js").then((module) => ({
    default: module.Breaches,
  })),
);
const BreachHub = lazyPage(() =>
  import("./pages/BreachHub.js").then((module) => ({
    default: module.BreachHub,
  })),
);
const Countries = lazyPage(() =>
  import("./pages/Countries.js").then((module) => ({
    default: module.Countries,
  })),
);
const CountryHub = lazyPage(() =>
  import("./pages/CountryHub.js").then((module) => ({
    default: module.CountryHub,
  })),
);
const CountryDecisionPack = lazyPage(() =>
  import("./pages/CountryDecisionPack.js").then((module) => ({ default: module.CountryDecisionPack })),
);
const CountryCompare = lazyPage(() =>
  import("./pages/CountryCompare.js").then((module) => ({
    default: module.CountryCompare,
  })),
);
const CountryMethodology = lazyPage(() =>
  import("./pages/CountryMethodology.js").then((module) => ({
    default: module.CountryMethodology,
  })),
);
const CountryMethodologyV2 = lazyPage(() =>
  import("./pages/CountryMethodologyV2.js").then((module) => ({
    default: module.CountryMethodologyV2,
  })),
);
const CountryChanges = lazyPage(() =>
  import("./pages/CountryChanges.js").then((module) => ({
    default: module.CountryChanges,
  })),
);
const RegulatoryTransparency = lazyPage(() =>
  import("./pages/RegulatoryTransparency.js").then((module) => ({
    default: module.RegulatoryTransparency,
  })),
);

// Shared Suspense fallback for the country routes.
const ROUTE_FALLBACK = <Waiting shape="page">Loading…</Waiting>;
const Years = lazyPage(() =>
  import("./pages/Years.js").then((module) => ({ default: module.Years })),
);
const YearHub = lazyPage(() =>
  import("./pages/YearHub.js").then((module) => ({ default: module.YearHub })),
);
const Sectors = lazyPage(() =>
  import("./pages/Sectors.js").then((module) => ({ default: module.Sectors })),
);
const SectorHub = lazyPage(() =>
  import("./pages/SectorHub.js").then((module) => ({
    default: module.SectorHub,
  })),
);
const Firms = lazyPage(() =>
  import("./pages/Firms.js").then((module) => ({ default: module.Firms })),
);
const FirmPage = lazyPage(() =>
  import("./pages/FirmPage.js").then((module) => ({
    default: module.FirmPage,
  })),
);
const Blog = lazyPage(() =>
  import("./pages/Blog.js").then((module) => ({ default: module.Blog })),
);
const BlogPost = lazyPage(() =>
  import("./pages/BlogPost.js").then((module) => ({
    default: module.BlogPost,
  })),
);
const FAQPage = lazyPage(() =>
  import("./pages/FAQ.js").then((module) => ({ default: module.FAQ })),
);
const SitemapPage = lazyPage(() =>
  import("./pages/Sitemap.js").then((module) => ({ default: module.Sitemap })),
);
const PillarPage = lazyPage(() =>
  import("./pages/PillarPage.js").then((module) => ({
    default: module.PillarPage,
  })),
);
const FinesWorkspace = lazyPage(() =>
  import("./pages/FinesWorkspace.js").then((module) => ({
    default: module.FinesWorkspace,
  })),
);
const FcaFineCase = lazyPage(() =>
  import("./pages/FcaFineCase.js").then((module) => ({
    default: module.FcaFineCase,
  })),
);
const FcaFirmHub = lazyPage(() =>
  import("./pages/FcaFirmHub.js").then((module) => ({
    default: module.FcaFirmHub,
  })),
);
const JurisdictionComparison = lazyPage(() => import("./pages/JurisdictionComparison.js"));
const RegulatorWorkspace = lazyPage(() =>
  import("./pages/RegulatorWorkspace.js").then((module) => ({
    default: module.RegulatorWorkspace,
  })),
);
const Regulators = lazyPage(() =>
  import("./pages/Regulators.js").then((module) => ({
    default: module.Regulators,
  })),
);
const Search = lazyPage(() =>
  import("./pages/Search.js").then((module) => ({ default: module.Search })),
);
const EnforcementMethodology = lazyPage(() =>
  import("./pages/EnforcementMethodology.js").then((module) => ({
    default: module.EnforcementMethodology,
  })),
);
const Monitor = lazyPage(() =>
  import("./pages/Monitor.js").then((module) => ({ default: module.Monitor })),
);
const UKEnforcement = lazyPage(() =>
  import("./pages/UKEnforcement.js").then((module) => ({
    default: module.UKEnforcement,
  })),
);
const BoardIntelligence = lazyPage(() =>
  import("./pages/BoardIntelligence.js").then((module) => ({
    default: module.BoardIntelligence,
  })),
);
const Roadmap = lazyPage(() =>
  import("./pages/Roadmap.js").then((module) => ({
    default: module.Roadmap,
  })),
);
const Contact = lazyPage(() =>
  import("./pages/Contact.js").then((module) => ({
    default: module.Contact,
  })),
);
const Features = lazyPage(() =>
  import("./pages/Features.js").then((module) => ({
    default: module.Features,
  })),
);
const About = lazyPage(() =>
  import("./pages/About.js").then((module) => ({
    default: module.About,
  })),
);
const Developers = lazyPage(() =>
  import("./pages/Developers.js").then((module) => ({
    default: module.Developers,
  })),
);
const CountryRules = lazyPage(() => import("./pages/CountryRules.js").then((module) => ({ default: module.CountryRules })));
const Watchlist = lazyPage(() => import("./pages/Watchlist.js").then((module) => ({ default: module.Watchlist })));
const ScoreUpdates = lazyPage(() => import("./pages/ScoreUpdates.js").then((module) => ({ default: module.ScoreUpdates })));
const CustomerCheck = lazyPage(() =>
  import("./pages/CustomerCheck.js").then((module) => ({ default: module.CustomerCheck })),
);
const Terms = lazyPage(() =>
  import("./pages/Terms.js").then((module) => ({
    default: module.Terms,
  })),
);
const Privacy = lazyPage(() =>
  import("./pages/Privacy.js").then((module) => ({
    default: module.Privacy,
  })),
);
const NotFound = lazyPage(() =>
  import("./pages/NotFound.js").then((module) => ({
    default: module.NotFound,
  })),
);
const OpsDashboard = lazyPage(() =>
  import("./pages/OpsDashboard.js").then((module) => ({
    default: module.OpsDashboard,
  })),
);

const router = createBrowserRouter([
  {
    path: "/ops",
    element: <Suspense fallback={ROUTE_FALLBACK}><OpsDashboard /></Suspense>,
  },
  {
    element: <SiteLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: "/",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Homepage />
          </Suspense>
        ),
      },
      {
        path: "/dashboard",
        element: <DashboardRedirect />,
      },
      {
        path: "/fines",
        element: <Suspense fallback={<DashboardSkeleton />}><FinesWorkspace view="overview" /></Suspense>,
      },
      {
        path: "/fines/actions",
        element: <Suspense fallback={<DashboardSkeleton />}><FinesWorkspace view="actions" /></Suspense>,
      },
      {
        path: "/fines/analytics",
        element: <Suspense fallback={<DashboardSkeleton />}><FinesWorkspace view="analytics" /></Suspense>,
      },
      {
        path: "/compare-jurisdictions",
        element: <Suspense fallback={<DashboardSkeleton />}><JurisdictionComparison /></Suspense>,
      },
      {
        path: "/fines/compare",
        element: <Suspense fallback={<DashboardSkeleton />}><FinesWorkspace view="compare" /></Suspense>,
      },
      {
        path: "/fca-fines/firms/:slug",
        element: <Suspense fallback={<DashboardSkeleton />}><FcaFirmHub /></Suspense>,
      },
      {
        path: "/fca-fines/:year/:firmSlug/:caseId",
        element: <Suspense fallback={<DashboardSkeleton />}><FcaFineCase /></Suspense>,
      },
      {
        path: "/board-pack",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <BoardIntelligence />
          </Suspense>
        ),
      },
      {
        path: "/board-pack/shared/:shareToken",
        element: <Suspense fallback={<div className="board-quick" aria-busy="true"><section className="board-quick__empty board-quick__empty--loading" aria-live="polite"><span className="board-quick__loading-mark" aria-hidden="true">R</span><div><span className="board-quick__loading-eyebrow">Secure read-only snapshot</span><h1>Opening shared Board Pack</h1><p>Loading the immutable pack and its control assurance summary.</p></div></section></div>}><BoardPackShared /></Suspense>,
      },
      {
        path: "/board-intelligence",
        element: <Navigate to="/board-pack" replace />,
      },
      {
        path: "/contact",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Contact />
          </Suspense>
        ),
      },
      {
        path: "/roadmap",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Roadmap />
          </Suspense>
        ),
      },
      {
        path: "/features",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Features />
          </Suspense>
        ),
      },
      {
        path: "/about",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <About />
          </Suspense>
        ),
      },
      {
        path: "/watchlist",
        element: <Suspense fallback={ROUTE_FALLBACK}><Watchlist /></Suspense>,
      },
      {
        path: "/countries/score-updates/:month?",
        element: <Suspense fallback={ROUTE_FALLBACK}><ScoreUpdates /></Suspense>,
      },
      {
        path: "/customer-check",
        element: <Suspense fallback={ROUTE_FALLBACK}><CustomerCheck /></Suspense>,
      },
      {
        path: "/terms",
        element: <Suspense fallback={ROUTE_FALLBACK}><Terms /></Suspense>,
      },
      {
        path: "/privacy",
        element: <Suspense fallback={ROUTE_FALLBACK}><Privacy /></Suspense>,
      },
      {
        path: "/developers",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Developers />
          </Suspense>
        ),
      },
      {
        path: "/search",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Search />
          </Suspense>
        ),
      },
      {
        path: "/methodology/enforcement",
        element: <Suspense fallback={ROUTE_FALLBACK}><EnforcementMethodology /></Suspense>,
      },
      {
        path: "/monitor",
        element: <Suspense fallback={ROUTE_FALLBACK}><Monitor /></Suspense>,
      },
      {
        // Retired: it covered the same ground as Research. The server sends a permanent redirect.
        path: "/intelligence",
        element: <Navigate to="/blog" replace />,
      },
      {
        path: "/uk-enforcement",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <UKEnforcement />
          </Suspense>
        ),
      },
      {
        path: "/topics",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Topics />
          </Suspense>
        ),
      },
      {
        path: "/topics/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <TopicCluster />
          </Suspense>
        ),
      },
      {
        path: "/breaches",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Breaches />
          </Suspense>
        ),
      },
      {
        path: "/breaches/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <BreachHub />
          </Suspense>
        ),
      },
      {
        path: "/countries",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Countries />
          </Suspense>
        ),
      },
      {
        path: "/countries/fatf-grey-list",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Countries />
          </Suspense>
        ),
      },
      {
        path: "/countries/methodology",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CountryMethodology />
          </Suspense>
        ),
      },
      {
        path: "/countries/methodology/v2",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CountryMethodologyV2 />
          </Suspense>
        ),
      },
      {
        path: "/countries/rules/:place?",
        element: <Suspense fallback={ROUTE_FALLBACK}><CountryRules /></Suspense>,
      },
      {
        path: "/countries/changes",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CountryChanges />
          </Suspense>
        ),
      },
      {
        path: "/countries/regulatory-transparency",
        element: <Suspense fallback={ROUTE_FALLBACK}><RegulatoryTransparency /></Suspense>,
      },
      { path: "/countries/compare", element: <Navigate to="/countries?tab=ratings" replace /> },
      {
        path: "/countries/compare/:pair",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CountryCompare />
          </Suspense>
        ),
      },
      {
        path: "/countries/:slug/decision-pack",
        element: <Suspense fallback={ROUTE_FALLBACK}><CountryDecisionPack /></Suspense>,
      },
      {
        path: "/countries/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CountryHub />
          </Suspense>
        ),
      },
      {
        path: "/years",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Years />
          </Suspense>
        ),
      },
      {
        path: "/years/:year",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <YearHub />
          </Suspense>
        ),
      },
      {
        path: "/sectors",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Sectors />
          </Suspense>
        ),
      },
      {
        path: "/sectors/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <SectorHub />
          </Suspense>
        ),
      },
      {
        path: "/firms",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Firms />
          </Suspense>
        ),
      },
      {
        path: "/firms/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <FirmPage />
          </Suspense>
        ),
      },
      {
        path: "/blog/payments-firm-fca-aml-enforcement",
        element: (
          <Navigate to="/blog/fca-aml-fines-anti-money-laundering" replace />
        ),
      },
      {
        path: "/blog/:slug",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <BlogPost />
          </Suspense>
        ),
      },
      {
        path: "/blog",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Blog />
          </Suspense>
        ),
      },
      {
        path: "/faq",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <FAQPage />
          </Suspense>
        ),
      },
      {
        path: "/sitemap",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <SitemapPage />
          </Suspense>
        ),
      },
      {
        path: "/guide/fca-enforcement",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <PillarPage />
          </Suspense>
        ),
      },
      {
        path: "/404",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <NotFound />
          </Suspense>
        ),
      },
      {
        path: "/regulators/:regulatorCode/dashboard",
        element: <RegulatorDashboardRedirect />,
      },
      {
        path: "/regulators",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <Regulators />
          </Suspense>
        ),
      },
      {
        path: "/regulators/:regulatorCode",
        element: <Suspense fallback={<DashboardSkeleton />}><RegulatorWorkspace view="overview" /></Suspense>,
      },
      {
        path: "/regulators/:regulatorCode/actions",
        element: <Suspense fallback={<DashboardSkeleton />}><RegulatorWorkspace view="actions" /></Suspense>,
      },
      {
        path: "/regulators/:regulatorCode/analytics",
        element: <Suspense fallback={<DashboardSkeleton />}><RegulatorWorkspace view="analytics" /></Suspense>,
      },
      {
        path: "/regulators/:regulatorCode/compare",
        element: <Suspense fallback={<DashboardSkeleton />}><RegulatorWorkspace view="compare" /></Suspense>,
      },
      {
        path: "*",
        element: (
          <Suspense fallback={ROUTE_FALLBACK}>
            <NotFound />
          </Suspense>
        ),
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
