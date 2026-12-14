import { useSEO } from "../hooks/useSEO.js";
import { WorkspaceReturnLink } from "../components/WorkspaceReturnLink.js";
import { enforcementMethodologyCopy } from "../data/enforcementMethodologyCopy.js";
import "../styles/content-page.css";
import "../styles/workspace-return.css";

export function EnforcementMethodology() {
  useSEO({
    title: "Enforcement Data Methodology | RegActions",
    description: enforcementMethodologyCopy.intro,
  });

  return <main className="content-page">
    {/* Breadcrumbs come from SiteHeader. This page used to hardcode a second
        trail claiming the user arrived from /search regardless of origin; the
        real origin now arrives as a ?from trail from the workspace sidebar. */}
    <WorkspaceReturnLink />
    <header><h1>Enforcement data methodology</h1><p>{enforcementMethodologyCopy.intro}</p></header>
    {enforcementMethodologyCopy.sections.map(({ title, text }) => <section key={title}><h2>{title}</h2><p>{text}</p></section>)}
  </main>;
}
