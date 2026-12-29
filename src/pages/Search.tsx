/**
 * Search Page - Enforcement Search
 */

import { useSearchParams } from "react-router-dom";
import { AskRegActions } from "../components/AskRegActions.js";
import { EnforcementExplorer } from "../components/EnforcementExplorer.js";
import { useSEO } from "../hooks/useSEO.js";

export function Search() {
  const [params] = useSearchParams();
  const ask = params.has("ask");
  useSEO({
    title: ask
      ? "Ask RegActions | Evidence-backed regulatory answers"
      : "Enforcement Explorer | Regulatory Evidence",
    description: ask
      ? "Evidence-backed answers incorporating country, sector, enforcement and regulatory requirements. Every answer links to its sources."
      : "Search live global regulatory enforcement actions by firm, regulator, country, and enforcement theme across FCA, SEC, SEBI, ECB, DFSA, and other tracked regulators.",
    keywords:
      "enforcement search, AML search, compliance search, regulatory fines search, firm enforcement lookup",
    canonicalPath: "/search",
    ogTitle: ask ? "Ask RegActions" : "Enforcement Search — RegActions",
    ogDescription: ask
      ? "Evidence-backed answers incorporating country, sector, enforcement and regulatory requirements."
      : "Search across 30+ global regulators and thousands of enforcement actions. Filter by firm, regulator, country, year, and fine amount.",
    ogType: "website",
    ogImage: "https://regactions.com/og-image.png",
  });

  if (ask) return <AskRegActions />;
  return <EnforcementExplorer />;
}
