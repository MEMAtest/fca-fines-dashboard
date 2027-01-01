// Capture the official public enforcement catalogue, including non-monetary
// outcomes. No site cookies, database access or third-party service.
import { setTimeout as pause } from "node:timers/promises";

const pages = [];
for (let pageNumber = 1; pageNumber <= (pages[0]?.pagination.totalPages ?? 1); pageNumber++) {
  if (pageNumber > 1) await pause(6100);
  const response = await fetch("https://ico.org.uk/api/search", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "MEMA-Regulatory-Scraper/1.0 (+https://regactions.com)",
    },
    body: JSON.stringify({ filters: [], pageNumber, order: "newest", rootPageId: 17222 }),
    redirect: "error",
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw Error("ICO public API HTTP " + response.status);
  const { pagination, results } = await response.json();
  if (pagination.showingPageNumber !== pageNumber || pagination.totalPages > 100 || !results.length)
    throw Error("ICO invalid pagination");
  pages.push({
    pagination,
    results: results.map(({ title, url, description, filterItemMetaData }) =>
      ({ title, url, description, filterItemMetaData })),
  });
}
console.log(JSON.stringify({ at: new Date().toISOString(), pages }));
