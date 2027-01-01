/** What a page is called, in words, from its address. Used where we describe a visit to ourselves. */
const PAGES: Record<string, string> = {
  "/": "Home page", "/dashboard": "Dashboard (now Fines)", "/404": "Page not found", "/fines": "Fines", "/fines/actions": "All enforcement cases", "/fines/analytics": "Fines charts", "/fines/compare": "Compare regulators",
  "/search": "Search and Ask", "/blog": "Research", "/countries": "Countries", "/countries/changes": "Country changes", "/countries/methodology": "How countries are scored",
  "/countries/fatf-grey-list": "FATF grey list", "/methodology/enforcement": "How enforcement is counted", "/regulators": "Regulators", "/uk-enforcement": "UK enforcement",
  "/topics": "Topics", "/breaches": "Breaches", "/years": "Years", "/sectors": "Sectors", "/firms": "Firms", "/board-pack": "Board Pack", "/board-pack/shared/:token": "A shared Board Pack",
  "/intelligence": "Intelligence", "/compare-jurisdictions": "Compare jurisdictions", "/customer-check": "Customer check", "/developers": "API for developers",
  "/faq": "Common questions", "/about": "About", "/contact": "Contact", "/sitemap": "Site map", "/monitor": "Alerts", "/privacy": "Privacy", "/terms": "Terms", "/guide/fca-enforcement": "Guide to FCA enforcement",
};
const CAPITALS = new Set("aml api cdd ctf eu fatf fca fos gdpr ico kyc occ pep peps pra psr sar sars sec sfo smcr sra tpr uae uk un us usa".split(" "));
const known = (list: Record<string, string>, key: string) => Object.prototype.hasOwnProperty.call(list, key);
const MONTHS = new Set("january february march april may june july august september october november december".split(" "));
const SMALL = new Set(["and", "of", "the"]);

const words = (slug: string) => {
  let text = slug;
  try { text = decodeURIComponent(slug); } catch { /* Not a valid address: show it as it came. */ }
  return text.replace(/[-_]+/g, " ").trim().split(" ").map((word) => (CAPITALS.has(word.toLowerCase()) ? word.toUpperCase() : word));
};
/** A month gets its capital only beside a year, because "may" and "march" are also plain words. */
const phrase = (slug: string) => { const text = words(slug).map((word, i, all) => (MONTHS.has(word) && /^\d{4}$/.test(all[i + 1] ?? "") ? word.charAt(0).toUpperCase() + word.slice(1) : word)).join(" "); return text.charAt(0).toUpperCase() + text.slice(1); };
const place = (slug: string) => words(slug).map((word, i) => (i && SMALL.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1))).join(" ");
const VIEWS: Record<string, string> = { actions: "cases", analytics: "charts", compare: "comparison", dashboard: "dashboard" };

export function pageName(path: string): string {
  const address = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (known(PAGES, address)) return PAGES[address];
  const [, section, name, more] = address.split("/");
  if (!name) return address;
  if (section === "regulators") return more && known(VIEWS, more) ? `${name.toUpperCase()} ${VIEWS[more]}` : name.toUpperCase();
  if (section === "countries") {
    if (name === "rules") return more ? `Rules in ${place(more)}` : "Rules by place";
    if (name === "score-updates") return more ? `Country score updates, ${more}` : "Country score updates";
    if (name === "compare" && more) {
      const [first, second] = more.split("-vs-");
      return second ? `${place(first)} compared with ${place(second)}` : address;
    }
    return more === "decision-pack" ? `${place(name)} decision pack` : more ? address : place(name);
  }
  if (more) return address;
  if (section === "blog") return `Article: ${phrase(name)}`;
  if (section === "years") return `Fines in ${name}`;
  if (section === "topics") return `Topic: ${phrase(name)}`;
  if (section === "breaches") return `Breach: ${phrase(name)}`;
  if (section === "sectors") return `Sector: ${phrase(name)}`;
  if (section === "firms") return `Firm: ${place(name)}`;
  return address;
}
