/**
 * GlobeHero - Interactive 3D Globe with side-by-side layout
 * Content left, globe right on light background with floating data cards
 */

import { formatCount, regulatorLines, totalRecords } from './countryRecords.js';
import { useRegulatorFigures } from '../hooks/useRegulatorFigures.js';
import { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Gavel, Users, Calendar, Activity, Flag } from 'lucide-react';
import {
  getRegulatorsForCountry,
  getCoveredCountries,
  getAllCountryInfo,
  getPipelineRegulatorsForCountry,
  getPipelineCountries,
  getAllPipelineCountryInfo,
} from '../data/countryRegulatorMapping.js';
import { FloatingStats, type FloatingStat } from './FloatingStats.js';
import { RegulatorMark } from './RegulatorMark.js';
import { LIVE_REGULATOR_NAV_ITEMS } from '../data/regulatorCoverage.js';
import { COUNTRY_COORDS, getGlobeAlpha2 } from '../data/globeCoverage.js';
import '../styles/globe-hero.css';

// Was `lazy(() => import('react-globe.gl'))`, which pulled `three` behind it:
// a 1,740 KB chunk on the homepage's critical path. D3Globe draws the same
// scene with d3-geo, which was already a dependency.
import { D3Globe } from './D3Globe.js';

interface GlobeHeroProps {
  /**
   * Render ONLY the globe, without this component's own headline, CTA,
   * stat cards and regulator grid. The homepage hero supplies all of those;
   * rendering both produced two competing headings and a second,
   * contradictory set of figures on the same page.
   */
  visualOnly?: boolean;
  /**
   * Authoritative figures from the page that renders this. GlobeHero otherwise
   * fetches its own stats endpoint, which returns DIFFERENT numbers from
   * /api/unified/overview — the homepage showed "54 live regulators" beside
   * this component's "61 live", and 38,116 actions beside 82,345. One page,
   * one source of truth.
   */
  figures?: {
    actions?: number | null;
    countries?: number | null;
    penalties?: string | null;
    regulatorFeeds?: number | null;
  };
  onCountryClick: (countryCode: string) => void;
}

interface Arc {
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  color: string;
  weight: number;
}

interface Point {
  lat: number;
  lng: number;
  size: number;
  color: string;
  label: string;
  status: 'live' | 'pipeline';
}


// Fallback stats (used if API fetch fails)
const FALLBACK_TOTAL_ACTIONS = LIVE_REGULATOR_NAV_ITEMS.reduce((sum, r) => sum + r.count, 0);
const FALLBACK_TOTAL_REGULATORS = LIVE_REGULATOR_NAV_ITEMS.length;
const FALLBACK_COVERED_COUNTRIES = getCoveredCountries().length;
const FALLBACK_EARLIEST_YEAR = Math.min(...LIVE_REGULATOR_NAV_ITEMS.map(r => r.earliestYear));
const FALLBACK_LATEST_YEAR = Math.max(...LIVE_REGULATOR_NAV_ITEMS.map(r => r.latestYear));
const FCA_DATA = LIVE_REGULATOR_NAV_ITEMS.find(r => r.code === 'FCA');

// Group live regulators by merged region for display
const REGION_LABELS: Record<string, string> = {
  'UK': 'UK & Europe',
  'Europe': 'UK & Europe',
  'North America': 'Americas',
  'Latin America': 'Americas',
  'APAC': 'Asia-Pacific',
  'MENA': 'Middle East & Africa',
  'Offshore': 'Offshore',
  'Africa': 'Middle East & Africa',
};

const REGULATORS_BY_REGION = (() => {
  const grouped = new Map<string, { code: string; name: string; overviewPath: string }[]>();
  for (const r of LIVE_REGULATOR_NAV_ITEMS) {
    const label = REGION_LABELS[r.region] ?? r.region;
    if (!grouped.has(label)) grouped.set(label, []);
    grouped.get(label)!.push({ code: r.code, name: r.name, overviewPath: r.overviewPath });
  }
  const displayOrder = ['UK & Europe', 'Americas', 'Asia-Pacific', 'Middle East & Africa', 'Offshore'];
  return displayOrder
    .filter(label => grouped.has(label))
    .map(label => ({ label, regulators: grouped.get(label)! }));
})();

// Auto-rotate resume delay after user interaction (ms)
/** Match globe pixel size to CSS container breakpoints */
/**
 * Sizes the globe to its CONTAINER, not the window.
 *
 * This previously read `window.innerWidth`, which was fine while the globe
 * owned a full-width section. Once it moved into the hero's right column the
 * two diverged: at a 1440px viewport it rendered 650px wide inside a 513px
 * column, so the wrapper's `overflow: hidden` clipped the right-hand overlay
 * cards — "41 countries monito…", "£55.53… in penalties tra…".
 *
 * Note the page-overflow gate cannot catch that: the clipping keeps
 * `scrollWidth` clean while the content is cut off.
 */
function useGlobeSize(containerRef: React.RefObject<HTMLElement | null>): number {
  const [size, setSize] = useState(480);

  useEffect(() => {
    const el = containerRef.current;

    const update = () => {
      const available = el?.clientWidth ?? window.innerWidth;
      // Cap so the globe never dominates a wide column, and floor so it stays
      // legible on a phone.
      const next = Math.max(260, Math.min(available, 620));
      setSize(Math.round(next));
    };

    update();

    if (el && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [containerRef]);

  return size;
}

export function GlobeHero({ onCountryClick, visualOnly = false, figures }: GlobeHeroProps) {
  const globeFrameRef = useRef<HTMLDivElement>(null);
  const globeSize = useGlobeSize(globeFrameRef);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const [countries, setCountries] = useState<{ features: any[] }>({ features: [] });
  const [isLoading, setIsLoading] = useState(false);

  // Dynamic stats from API
  const [stats, setStats] = useState({
    totalActions: FALLBACK_TOTAL_ACTIONS,
    fcaActions: null as number | null,
    totalRegulators: FALLBACK_TOTAL_REGULATORS,
    totalCountries: FALLBACK_COVERED_COUNTRIES,
    earliestYear: FALLBACK_EARLIEST_YEAR,
    latestYear: FALLBACK_LATEST_YEAR,
  });

  // Fetch real-time stats from API
  useEffect(() => {
    fetch('/api/globe/stats')
      .then(res => res.json())
      .then(data => {
        setStats({
          totalActions: data.totalActions,
          fcaActions: typeof data.fcaActions === 'number' ? data.fcaActions : null,
          totalRegulators: data.totalRegulators,
          totalCountries: data.totalCountries,
          earliestYear: data.earliestYear,
          latestYear: data.latestYear,
        });
      })
      .catch(err => {
        console.warn('Failed to fetch globe stats, using fallback:', err);
        // Keep fallback values
      });
  }, []);

  // 4 floating data cards around the globe (dark translucent panels with icons)
  const globeStats: FloatingStat[] = useMemo(() => {
    if (visualOnly) {
      // Three cards, matching the design, all from the caller's figures. A card
      // whose figure is unavailable is omitted rather than shown as a zero or a
      // stale fallback.
      const cards: FloatingStat[] = [];
      if (typeof figures?.actions === 'number') {
        cards.push({ value: figures.actions.toLocaleString(), label: 'total enforcement actions', variant: 'inside', size: 'lg', top: '12%', left: '2%', icon: <Activity size={16} /> });
      }
      if (typeof figures?.countries === 'number') {
        cards.push({ value: `${figures.countries}`, label: 'countries monitored', variant: 'inside', size: 'md', top: '8%', right: '4%', icon: <Flag size={16} /> });
      }
      if (figures?.penalties) {
        cards.push({ value: figures.penalties, label: 'in penalties tracked', variant: 'inside', size: 'lg', bottom: '20%', right: '2%', icon: <Gavel size={16} /> });
      }
      return cards;
    }
    return [
      { value: stats.totalActions.toLocaleString(), label: 'Total Enforcement Actions', variant: 'inside', size: 'lg', top: '10%', left: '5%', icon: <Activity size={16} /> },
      { value: `${stats.totalCountries}`, label: 'Countries Monitored', variant: 'inside', size: 'md', top: '8%', right: '5%', icon: <Flag size={16} /> },
      { value: `${stats.totalRegulators}`, label: 'Live Regulators on Dashboard', variant: 'inside', size: 'md', bottom: '18%', left: '5%', icon: <Users size={16} /> },
      { value: `${stats.earliestYear}\u2013${stats.latestYear}`, label: 'Dated record coverage', variant: 'inside', size: 'lg', bottom: '18%', right: '2%', icon: <Calendar size={16} /> },
    ];
  }, [stats, visualOnly, figures]);

  const coveredCountries = useMemo(() => new Set(getCoveredCountries()), []);
  const pipelineCountries = useMemo(() => new Set(getPipelineCountries()), []);

  const arcsData = useMemo(() => {
    const allCountries = getAllCountryInfo();
    const arcs: Arc[] = [];
    const hubs = allCountries
      .filter(c => COUNTRY_COORDS[c.countryCode])
      .sort((a, b) => b.totalRecords - a.totalRecords)
      .slice(0, 15);

    hubs.forEach((hub, i) => {
      hubs.slice(i + 1, i + 4).forEach(target => {
        const start = COUNTRY_COORDS[hub.countryCode];
        const end = COUNTRY_COORDS[target.countryCode];
        if (start && end) {
          const weight = (hub.totalRecords + target.totalRecords) / 2;
          arcs.push({
            startLat: start.lat, startLng: start.lng,
            endLat: end.lat, endLng: end.lng,
            color: `rgba(6, 182, 212, ${Math.min(weight / 200, 0.6)})`,
            weight,
          });
        }
      });
    });
    return arcs;
  }, []);

  const pointsData = useMemo(() => {
    const allCountries = getAllCountryInfo();
    const points: Point[] = [];
    allCountries.forEach(country => {
      const coords = COUNTRY_COORDS[country.countryCode];
      if (coords) {
        points.push({
          lat: coords.lat, lng: coords.lng,
          size: Math.max(0.15, Math.min(country.totalRecords / 100, 1.5)),
          color: '#06b6d4',
          label: country.countryName,
          status: 'live',
        });
      }
    });
    getAllPipelineCountryInfo().forEach(country => {
      if (coveredCountries.has(country.countryCode)) return;
      const coords = COUNTRY_COORDS[country.countryCode];
      if (!coords) return;
      points.push({
        lat: coords.lat,
        lng: coords.lng,
        size: 0.2,
        color: '#A8B6C2',
        label: `${country.countryName} — upcoming`,
        status: 'pipeline',
      });
    });
    return points;
  }, [coveredCountries]);

  useEffect(() => {
    const loadCountries = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 4000);
        const [topoData, topojsonClient] = await Promise.all([
          // Same-origin vendored topology (public/world-countries-110m.json,
          // 107KB). Was '//unpkg.com/world-atlas/countries-110m.json', which
          // put an external CDN on the critical path of the highest-traffic
          // page and got CORS-blocked in some contexts — while the identical
          // file was already vendored and used by CountryRiskMap via
          // mapShared.ts. Same origin also means the two share the HTTP cache.
          fetch('/world-countries-110m.json', { signal: controller.signal }).then(res => res.json()),
          import('topojson-client')
        ]);
        window.clearTimeout(timeoutId);
        const countriesFeature = topojsonClient.feature(topoData, topoData.objects.countries);
        setCountries(countriesFeature as any);
      } catch (error) {
        console.warn('Failed to load globe data, rendering without country polygons:', error);
      }
    };
    loadCountries();
  }, []);

  const handlePolygonHover = useCallback((polygon: any) => {
    if (polygon) {
      const countryCode = getGlobeAlpha2(polygon);
      const info = countryCode
        ? getRegulatorsForCountry(countryCode) ?? getPipelineRegulatorsForCountry(countryCode)
        : null;
      if (info && countryCode) setHoveredCountry(countryCode);
    } else {
      setHoveredCountry(null);
    }
  }, []);

  const handlePolygonClick = useCallback((polygon: any) => {
    if (polygon) {
      const countryCode = getGlobeAlpha2(polygon);
      const info = countryCode ? getRegulatorsForCountry(countryCode) : null;
      if (info && countryCode) onCountryClick(countryCode);
    }
  }, [onCountryClick]);

  if (isLoading) {
    return (
      <div className="globe-hero-wrapper globe-hero-wrapper--loading">
        <div className="globe-hero__loading">
          <div className="spinner" />
          <p>Loading interactive globe...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`globe-hero-wrapper${visualOnly ? ' globe-hero-wrapper--visual-only' : ''}`}>
      {/* ===== LEFT COLUMN: Content (suppressed in visualOnly) ===== */}
      {!visualOnly && (
      <div className="globe-hero-wrapper__left">
        {/* h2, not h1: the homepage's own hero owns the single <h1>. Two
            <h1> elements on the highest-traffic page is an SEO defect. */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="globe-hero__title"
        >
          Multi-regulator<br />enforcement intelligence
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="globe-hero__description"
        >
          Global enforcement intelligence across {LIVE_REGULATOR_NAV_ITEMS.length} configured live financial regulators worldwide.
        </motion.p>

        <motion.a
          href="/fines?regulator=FCA&country=GB"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="globe-hero__cta"
        >
          Explore UK enforcement
        </motion.a>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35 }}
          className="globe-hero__stats-row"
        >
          <div className="hero-stat-card hero-stat-card--premium">
            <div className="hero-stat-card__icon-row"><Gavel size={18} className="hero-stat-card__icon" /></div>
            <div className="hero-stat-card__value">{stats.fcaActions === null ? '—' : `${stats.fcaActions.toLocaleString()} FCA`}</div>
            <div className="hero-stat-card__label">actions</div>
            <div className="hero-stat-card__sub">{stats.fcaActions === null ? 'LIVE COUNT UNAVAILABLE' : `SINCE ${FCA_DATA?.earliestYear ?? 2013}`}</div>
          </div>
          <div className="hero-stat-card hero-stat-card--premium">
            <div className="hero-stat-card__icon-row"><Users size={18} className="hero-stat-card__icon" /></div>
            <div className="hero-stat-card__value">{stats.totalRegulators} live</div>
            <div className="hero-stat-card__label">regulators</div>
            <div className="hero-stat-card__sub">DASHBOARD COVERAGE</div>
          </div>
          <div className="hero-stat-card hero-stat-card--premium">
            <div className="hero-stat-card__icon-row"><Calendar size={18} className="hero-stat-card__icon" /></div>
            <div className="hero-stat-card__value">{stats.earliestYear}&ndash;{stats.latestYear}</div>
            <div className="hero-stat-card__label">coverage</div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.45 }}
          className="globe-hero__regulator-grid-section"
        >
          <h3 className="globe-hero__regulator-grid-header">
            Active Regulators Covered (Total {stats.totalRegulators})
          </h3>
          {REGULATORS_BY_REGION.map(({ label, regulators }) => (
            <div key={label} className="globe-hero__region-group">
              <span className="globe-hero__region-label">{label}</span>
              <div className="globe-hero__regulator-grid">
                {regulators.map(({ code, name, overviewPath }) => (
                  <a key={code} href={overviewPath} className="globe-hero__regulator-item">
                    <RegulatorMark regulator={code} size="small" />
                    <span className="globe-hero__regulator-code">{code}</span>
                    <span className="globe-hero__regulator-name">{name}</span>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </motion.div>
      </div>

      )}

      {/* ===== RIGHT COLUMN: Globe on light bg ===== */}
      <div className="globe-hero-wrapper__right">
        <div className="globe-container" ref={globeFrameRef}>
          <D3Globe
            features={countries.features}
            size={globeSize}
            covered={coveredCountries}
            pipeline={pipelineCountries}
            hovered={hoveredCountry}
            arcs={arcsData}
            points={pointsData}
            alpha2={getGlobeAlpha2}
            onHover={handlePolygonHover}
            onSelect={handlePolygonClick}
          />

          {/* Hover tooltip */}
          {hoveredCountry && <HoverTooltip countryCode={hoveredCountry} />}

          {/* Floating data cards around the globe */}
          <FloatingStats stats={globeStats} />

          {visualOnly && (
            <div className="globe-legend">
              <div className="globe-legend__row">
                <span className="globe-legend__swatch globe-legend__swatch--covered" aria-hidden="true" />
                {typeof figures?.countries === 'number'
                  ? `${figures.countries} countries covered`
                  : 'countries covered'}
              </div>
              <div className="globe-legend__row globe-legend__row--pipeline">
                <span className="globe-legend__swatch globe-legend__swatch--pipeline" aria-hidden="true" />
                Upcoming coverage
              </div>
              <div className="globe-legend__row globe-legend__row--muted">
                <span className="globe-legend__swatch globe-legend__swatch--uncovered" aria-hidden="true" />
                Not yet covered
              </div>
              <div className="globe-legend__row">
                <span className="globe-legend__dot" aria-hidden="true" />
                {typeof figures?.regulatorFeeds === 'number'
                  ? `${figures.regulatorFeeds} regulators covered`
                  : 'regulators covered'}
              </div>
              <p className="globe-legend__hint">Drag to rotate · tap a country</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function HoverTooltip({ countryCode }: { countryCode: string }) {
  const figures = useRegulatorFigures();
  const liveInfo = getRegulatorsForCountry(countryCode);
  const info = liveInfo ?? getPipelineRegulatorsForCountry(countryCode);
  if (!info) return null;
  const isPipeline = !liveInfo;
  const total = liveInfo && figures ? totalRecords(regulatorLines(liveInfo, figures)) : null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.2 }}
      className="globe-tooltip"
    >
      <div className="globe-tooltip__header">
        <h4>{info.countryName}</h4>
        <span className={`globe-tooltip__count${isPipeline ? ' globe-tooltip__count--pipeline' : ''}`}>
          {isPipeline ? 'Upcoming coverage' : total === null ? '' : `${formatCount(total)} records`}
        </span>
      </div>
      <div className="globe-tooltip__regulators">
        {info.regulators.map((reg: any) => (
          isPipeline ? (
            <span key={reg.code} className="regulator-badge regulator-badge--pipeline">{reg.code}</span>
          ) : (
            <a key={reg.code} href={`/regulators/${reg.code.toLowerCase()}`} className="regulator-badge regulator-badge--clickable">
              <RegulatorMark regulator={reg.code} size="small" />{reg.code}
            </a>
          )
        ))}
      </div>
      <p className="globe-tooltip__hint">
        {isPipeline ? 'We’re adding these regulators next.' : 'Click for regulator details'}
      </p>
    </motion.div>
  );
}
