import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMediaQuery } from "./explorer/useMediaQuery.js";
import { getCountryByIso2, countrySlug } from "../data/countries.js";
import { MeridianMark } from "./RegActionsLogo.js";
import "../styles/site-footer.css";
import { ExportAccountLine } from "../account/ExportAccountLine.js";

// Top-traffic-likely country risk reports surfaced in the footer of every page.
// Mirrors FOOTER_COUNTRY_ISO2 in scripts/prerender-seo.ts so the prerendered
// footer and this React footer stay byte-for-byte aligned (hydration match).
const FOOTER_COUNTRY_ISO2 = [
  "US", "GB", "CN", "RU", "IN", "BR", "DE", "FR", "JP", "SG",
  "AE", "CH", "NG", "ZA", "MX", "TR", "SA", "HK", "IE", "KY",
] as const;

const EXPLORE_LINKS: Array<[string, string]> = [
  ["Country risk reports", "/countries"],
  ["Customer check", "/customer-check"],
  ["Country watchlist", "/watchlist"],
  ["Regulator data hub", "/regulators"],
  ["Enforcement topics", "/topics"],
  ["Breach categories", "/breaches"],
];

const DATA_LINKS: Array<[string, string]> = [
  ["Scoring methodology", "/countries/methodology"],
  ["Country risk changes", "/countries/changes"],
  ["Monthly score updates", "/countries/score-updates"],
  ["Registered data API", "/developers"],
  ["FATF grey list", "/countries/fatf-grey-list"],
  ["UK, EU and US rules", "/countries/rules"],
  ["Fines by industry", "/sectors"],
  ["Sitemap", "/sitemap"],
];

const COMPANY_LINKS: Array<[string, string]> = [
  ["About", "/about"],
  ["Roadmap", "/roadmap"],
  ["Features", "/features"],
  ["Terms of use", "/terms"],
  ["Privacy", "/privacy"],
  ["Contact", "/contact"],
];


function footerCountries() {
  return FOOTER_COUNTRY_ISO2.map((iso2) => {
    const country = getCountryByIso2(iso2);
    return country ? { name: country.name, slug: countrySlug(country) } : null;
  }).filter((c): c is { name: string; slug: string } => Boolean(c));
}

/** One group of links. On a phone the heading opens and closes it, so the footer stays short. */
function FooterGroup({ label, title, wide = false, children }: { label: string; title: string; wide?: boolean; children: ReactNode }) {
  const phone = useMediaQuery("(max-width: 640px)");
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <nav className={`site-footer__col${wide ? " site-footer__col--wide" : ""}`} aria-label={label} data-open={open || undefined}>
      <h2 className="site-footer__heading">
        {phone ? (
          <button type="button" className="site-footer__toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
            {title}
          </button>
        ) : title}
      </h2>
      <ul id={listId} className={wide ? "site-footer__countries" : undefined}>{children}</ul>
    </nav>
  );
}

function footerLinks(links: Array<[string, string]>) {
  return links.map(([label, href]) => (
    <li key={href}>
      <Link to={href}>{label}</Link>
    </li>
  ));
}

export function SiteFooter() {
  const countries = footerCountries();
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer" aria-label="Site links">
      <div className="site-footer__top">
        <div className="site-footer__brand">
          <div className="site-footer__wordmark">
            <MeridianMark size={24} color="#FFFFFF" accent="#0FA77D" />
            RegActions
          </div>
          <p className="site-footer__tagline">
            Global regulatory enforcement intelligence, sourced from official
            regulator publications.
          </p>
        </div>
        <FooterGroup label="Explore RegActions" title="Explore">{footerLinks(EXPLORE_LINKS)}</FooterGroup>
        <FooterGroup label="Data" title="Data">{footerLinks(DATA_LINKS)}</FooterGroup>
        <FooterGroup label="Company" title="Company">{footerLinks(COMPANY_LINKS)}</FooterGroup>
      </div>
      <div className="site-footer__inner">
        <FooterGroup label="Popular country risk reports" title="Popular country risk reports" wide>
          {footerLinks(countries.map((c) => [c.name, `/countries/${c.slug}`]))}
        </FooterGroup>
      </div>
      <div className="site-footer__bottom">
        <span>© {year} RegActions. All rights reserved.</span>
        <span className="site-footer__bottom-mono">
          Sourced from official regulator publications
        </span>
        <ExportAccountLine />
      </div>
    </footer>
  );
}
