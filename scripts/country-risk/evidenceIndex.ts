import { load } from "cheerio";

export function assessmentIndex(html: string, id: "je" | "gg") {
  const $ = load(html);
  // A Jersey site-wide outage banner appeared in the December reference.
  // Keep every other heading, paragraph and document link under review.
  if (id === "je") $("p.publicNotice").filter((_, el) => $(el).text().trim() === "Online forms unavailable").remove();
  const content = $("h1,h2,p").text().replace(/\s+/g, " ").trim();
  if (!content.includes(id === "je" ? "Money Laundering (2023)" : "December 2023"))
    throw new Error("Check assessment index " + id);
  return [content, $("a[href]").toArray().map(a => $(a).attr("href")).filter(h => /NRA|assessment|\.pdf/i.test(h!))];
}

export function swissIndex(html: string) {
  const ch = JSON.parse(load(html)("#__NUXT_DATA__").text());
  // The publisher reorders the same entries. Retain duplicates and URLs.
  return ch.filter((v: { metaInfos?: number }) => v?.metaInfos)
    .map((v: { title: number; url: number }) => [ch[v.title], ch[v.url]])
    .sort((a: unknown[], b: unknown[]) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0);
}
