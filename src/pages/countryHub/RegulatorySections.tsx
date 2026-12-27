import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { AuthorityMark } from "../../components/AuthorityMark.js";
import { roleLabel } from "../../data/regulatorySignal.js";
import { formatDate } from "../../data/countryView.js";
import { authoritySiteStatus } from "./shared.js";
import type { HubModel } from "./model.js";

export function Frameworks({ m }: { m: HubModel }) {
  const { view, regulatory, fatfNetworkLabel, meLink, egmont, frameworkSignals, statusHeading } = m;
  return (
    <section className="cp-section">
      <h2>Regulators and legal framework</h2>
      <div className="cx-card cx-regf">
        <div className="cp-cols">
          <div>
            <h3>FATF network</h3>
            <p><strong>{fatfNetworkLabel}</strong></p>
            {regulatory.fsrbs.length > 0 && !regulatory.fatfMember && (
              <p className="cp-note">This is a regional assessment body, not the country&rsquo;s geographic region or a national regulator.</p>
            )}
            {regulatory.fsrbs.length > 0 && (
              <ul>
                {regulatory.fsrbs.map((body) => (
                  <li key={body.code}><a href={body.url} target="_blank" rel="noopener noreferrer">{body.fullName} <ExternalLink size={12} aria-hidden="true" /></a></li>
                ))}
              </ul>
            )}
            {view.fatf && <p className="cp-note">Listed on the FATF {statusHeading.toLowerCase()} as of the {formatDate(view.lastPlenary)} plenary.</p>}
            {meLink && (
              <p className="cp-note">
                Last mutual evaluation: {meLink.year} ·{" "}
                <a href={meLink.reportUrl} target="_blank" rel="noopener noreferrer">report <ExternalLink size={12} aria-hidden="true" /></a>
              </p>
            )}
          </div>
          <div>
            <h3>National regulators</h3>
            {regulatory.regulators.length > 0 ? (
              <ul>
                {regulatory.regulators.map((item) => (
                  <li key={item.code}>
                    <Link to={item.overviewPath}><b>{item.code}</b> {item.fullName}</Link>
                    <span className="cp-note"> Live feed · {item.years}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="cp-note">Regulator profiles not yet available on RegActions.</p>}
            <p>
              <b>Financial intelligence unit:</b>{" "}
              {egmont
                ? `Egmont Group member${egmont.fiu ? ` (${egmont.fiu})` : ""}${egmont.suspended ? " · suspended since Oct 2023" : ""}`
                : "Not an Egmont Group member"}
            </p>
          </div>
          <div>
            <h3>Framework signals</h3>
            <dl className="cp-signals">
              {frameworkSignals.map((signal) => <div key={signal.label}><dt>{signal.label}</dt><dd>{signal.value}</dd></div>)}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

export function WhoRegulates({ m }: { m: HubModel }) {
  const { country, regulatorySignal } = m;
  if (!regulatorySignal) return null;
  const figures = [
    { value: regulatorySignal.officialDirectoryAuthorities, label: "official authorities mapped" },
    { value: regulatorySignal.officialDirectoryRoles.length, label: "mandate families evidenced" },
    { value: regulatorySignal.liveRegulators || "Not yet covered", label: "regulators covered" },
    { value: regulatorySignal.liveObservedRecords ? regulatorySignal.liveObservedRecords.toLocaleString("en-GB") : "Not yet covered", label: "observed actions in snapshot" },
  ];
  return (
    <section className="cp-section" aria-labelledby="regulatory-signal-heading">
      <h2 id="regulatory-signal-heading">Who regulates {country.name}?</h2>
      <div className="cx-card cx-regsignal">
        <p>Official mandates and publication access. This is separate from the country risk score: it does not judge regulatory strength or add points.</p>
        {regulatorySignal.authorities.length > 0 ? (
          <ul className="cp-authorities" aria-label={`Authorities regulating ${country.name}`}>
            {regulatorySignal.authorities.map((authority) => (
              <li key={`${authority.name}-${authority.website ?? ""}`}>
                <div className="cp-authorities__head"><AuthorityMark authority={authority} /><strong>{authority.name}</strong></div>
                <p>{(authority.mandate.length ? authority.mandate : authority.roles).map(roleLabel).join(" · ") || "Mandate family not classified"}</p>
                <p className="cp-note">
                  Identified from {authority.directorySources.join(", ") || "the official directory snapshot"}
                  {" · "}{authoritySiteStatus(authority.accessState)}
                  {authority.evidenceLevel === "enforcement-visible" || authority.evidenceLevel === "score-eligible" ? " · publishes enforcement outcomes" : ""}
                </p>
                {authority.website && <a href={authority.website} target="_blank" rel="noopener noreferrer">Official site <ExternalLink size={12} aria-hidden="true" /></a>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="cp-warn">No authority was resolved in the directory snapshot. That is an absence of evidence, not a finding that {country.name} has no regulator.</p>
        )}
        <dl className="cp-figures" aria-label="Regulatory ecosystem summary">
          {figures.map((figure) => <div key={figure.label}><dt>{figure.label}</dt><dd>{figure.value}</dd></div>)}
        </dl>
        <p className="cp-note">
          {regulatorySignal.authorityEvidenceState === "external-evidence-only"
            ? "Domestic authority publication is not observable in this evidence set; external risk evidence is preserved separately."
            : regulatorySignal.authorityEvidenceState === "unobservable"
              ? "Domestic authority publication is not publicly observable."
              : "Where a site could not be read, that is a limit on this check, not a finding that the authority takes no enforcement action."}
        </p>
        {regulatorySignal.authorityEvidenceNote && (
          <p className="cp-note">
            {regulatorySignal.authorityEvidenceNote}
            {regulatorySignal.externalAuthorityEvidenceUrl && <> <a href={regulatorySignal.externalAuthorityEvidenceUrl} target="_blank" rel="noopener noreferrer">Review external evidence <ExternalLink size={12} aria-hidden="true" /></a></>}
          </p>
        )}
        <p className="cp-note">
          Route-by-route provenance (directory evidence, publication candidates, scan dates and qualification state) is
          available as PDF, CSV and JSON through the <Link to="/developers#access">registered API</Link>.
        </p>
      </div>
    </section>
  );
}
