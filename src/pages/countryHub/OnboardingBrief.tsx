import { Link } from "react-router-dom";
import { ArrowUpRight, ShieldCheck, TriangleAlert } from "lucide-react";
import { countryBrief } from "../../data/countryBrief.js";
import { formatDate, type CountryView } from "../../data/countryView.js";

/** What a firm should know and check before taking on a customer linked to this country. */
export function OnboardingBrief({ view }: { view: CountryView }) {
  const brief = countryBrief(view);
  const priority = brief.broad || brief.verify || brief.action || brief.route === "targeted-programme-review";
  const Icon = priority ? TriangleAlert : ShieldCheck;
  const regulators = view.enforcement?.regulators ?? [];
  return (
    <section className="cp-card cp-brief" id="onboarding" aria-labelledby="onboarding-title">
      <div className="cp-brief__main">
        <h2 id="onboarding-title">What matters for onboarding</h2>
        <p>{brief.context}</p>
        <p><strong>What to check. </strong>{brief.checks}</p>
      </div>
      <div className="cp-brief__side">
        <div className={priority ? "cp-brief__check cp-brief__check--priority" : "cp-brief__check"}>
          <Icon size={18} aria-hidden="true" />
          <p><strong>{brief.verify ? "Verify sanctions" : "Sanctions"}</strong> {brief.restriction}</p>
        </div>
        <nav className="cp-brief__links" aria-label="Sources for this summary">
          {brief.sources.map(({ label, url }) => (
            <a key={label} href={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={13} aria-hidden="true" /></a>
          ))}
        </nav>
        {regulators.length > 0 && (
          <nav className="cp-brief__links" aria-label="Enforcement records">
            <strong>Enforcement records</strong>
            {regulators.map((reg) => <Link key={reg.code} to={reg.overviewPath} title={reg.fullName}>{reg.code} →</Link>)}
          </nav>
        )}
        <p className="cp-note">FATF lists as of {formatDate(view.lastPlenary)}.</p>
      </div>
    </section>
  );
}
