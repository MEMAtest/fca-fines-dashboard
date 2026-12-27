import { getCountryByIso2 } from "../../data/countries.js";
import { useEffect } from "react";
import { CountryFlag } from "../../components/CountryFlag.js";
import { LocalRegister, scopeNotes } from "./LocalRegister.js";
import { ExternalLink, Landmark } from "lucide-react";
import { Link } from "react-router-dom";

// Official reading links only. These are not feeds or inputs to risk scores.
export const sources = new Map<string, [string, string, string]>([
  ["PA", ["Superintendencia de Bancos de Panamá",
    "The banking supervisor lists fines above B/.5,000 once administrative proceedings are final. The register covers banking, trust services and financial crime prevention. Choose a year and select «Aplicar» to see the firms, amounts and reasons in Spanish.",
    "https://www.superbancos.gob.pa/sanciones"]],
  ["VG", ["British Virgin Islands Financial Services Commission",
    "Check the action beside each firm. A licence withdrawal is different from a financial penalty. Open the firm's name for the notice.",
    "https://www.bvifsc.vg/alerts/enforcement-actions"]],
  ["BS", ["Securities Commission of The Bahamas",
    "Read the settlement agreements for the terms agreed with each party. These cover securities matters, not all banking enforcement.",
    "https://scb.gov.bs/enforcement/settlements/"]],
  ["MU", ["Financial Services Commission, Mauritius",
    "Open a dated public notice to see the decision and the firm involved. These notices concern non-bank financial services.",
    "https://www.fscmauritius.org/enforcement/enforcement-actions"]],
  ["SC", ["Seychelles Financial Services Authority",
    "Check the authority’s disciplinary actions for the firm and the measure taken. A restriction on a licence does not by itself establish a fine.",
    "https://fsaseychelles.sc/media-corner/regulatory-updates"]],
  ["BZ", ["Financial Services Commission of Belize",
    "Check the Commission’s enforcement publications for the type of action taken. A warning alone does not establish a financial penalty.",
    "https://www.belizefsc.org.bz/suspension-revocation-notice/"]],
  ["BM", ["Bermuda Monetary Authority",
    "Use the table to find the type of action, then open the notice for the reasons and any civil penalty.",
    "https://www.bma.bm/enforcement-action"]],
  ["KY", ["Cayman Islands Monetary Authority",
    "Review the authority’s administrative fines. Other enforcement measures, such as licence restrictions, may appear in separate notices.",
    "https://www.cima.ky/administrative-fines"]],
]);

export function EnforcementSources({ iso2 }: { iso2: string }) {
  useEffect(()=>{
    if(window.location.hash!=="#local-enforcement") return;
    const frame=requestAnimationFrame(()=>document.getElementById("local-enforcement")?.scrollIntoView({block:"start"}));
    return ()=>cancelAnimationFrame(frame);
  },[iso2]);
  const source = sources.get(iso2);
  if (!source) return null;
  const [name, , url] = source;
  return (
    <section id="local-enforcement" className="cx-card local-enforcement" aria-label="Local enforcement">
      <span className="cx-card__eyebrow"><Landmark size={14} aria-hidden="true" /> <CountryFlag iso2={iso2} size="sm" /> {getCountryByIso2(iso2)?.name} · Local enforcement</span>
      <h2 style={{ fontSize: "clamp(1.2rem, 2vw, 1.65rem)", margin: "8px 0" }}>{name}</h2>
      <p style={{ fontSize: "0.94rem", lineHeight: 1.55, margin: 0 }}>{scopeNotes[iso2]}</p>
      <LocalRegister code={iso2} key={iso2} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>
        <Link className="cx-card__link" to={"/countries?view=offshore&base=" + iso2}>Compare offshore financial centres</Link>
        {iso2 === "KY" && <Link className="cx-card__link" to="/regulators/cima">Explore CIMA on RegActions</Link>}
        <a className="cx-card__link" href={url} target="_blank" rel="noopener noreferrer">
          {iso2 === "PA" ? "View fines by year (Spanish)" : "View the regulator’s publications"} <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
