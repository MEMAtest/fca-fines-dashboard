import { LINK_TYPES } from "../../src/data/customerCheck.js";
import {
  CUSTOMER_CHECK_API_HEADING, CUSTOMER_CHECK_API_INTRO, CUSTOMER_CHECK_DESCRIPTION, CUSTOMER_CHECK_EXAMPLES, CUSTOMER_CHECK_HEADING,
  CUSTOMER_CHECK_INTRO, CUSTOMER_CHECK_PATH, CUSTOMER_CHECK_PRIVACY, CUSTOMER_CHECK_RULES, CUSTOMER_CHECK_TITLE,
} from "../../src/data/customerCheckPage.js";

/** The static copy of /customer-check, so search engines and AI assistants can read it without running the page. */
export function customerCheckPage(escapeHtml: (text: string) => string, baseUrl: string) {
  const rules = CUSTOMER_CHECK_RULES.map((rule) => `<h3>${escapeHtml(rule.heading)}</h3><p>${escapeHtml(rule.body)}</p>`).join("");
  const links = Object.values(LINK_TYPES).map((rule) => `<li>${escapeHtml(rule.label)}</li>`).join("");
  const body = `<p>${escapeHtml(CUSTOMER_CHECK_INTRO)}</p><p>${escapeHtml(CUSTOMER_CHECK_PRIVACY)}</p><h2>Countries you can add</h2><ul>${links}</ul><h2>How the check works</h2>${rules}<h2>${escapeHtml(CUSTOMER_CHECK_API_HEADING)}</h2><p>${escapeHtml(CUSTOMER_CHECK_API_INTRO)}</p><pre><code>${escapeHtml(CUSTOMER_CHECK_EXAMPLES[0].code)}</code></pre><p><a href="/developers#access">Ask for a licence</a> or <a href="/developers#reference">read the full reference</a>. See also the <a href="/countries">country risk reports</a> and <a href="/countries/methodology">how we score countries</a>.</p>`;
  return {
    path: CUSTOMER_CHECK_PATH,
    title: CUSTOMER_CHECK_TITLE,
    description: CUSTOMER_CHECK_DESCRIPTION,
    keywords: "customer country risk check, KYC country risk, AML customer risk assessment, country risk API",
    ogType: "website",
    breadcrumbLabel: "Customer check",
    bodyContent: `<div class="seo-doc"><div class="seo-doc__container"><article class="seo-doc__article"><h1 class="seo-doc__title">${escapeHtml(CUSTOMER_CHECK_HEADING)}</h1><div class="seo-doc__body">${body}</div></article></div></div>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "RegActions customer check",
      url: `${baseUrl}${CUSTOMER_CHECK_PATH}`,
      description: CUSTOMER_CHECK_DESCRIPTION,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      publisher: { "@id": `${baseUrl}/#organization` },
    },
  };
}
