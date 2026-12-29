import { formatDate } from "../../src/data/countryView.js";
import { bandLabel } from "../../src/data/countryRiskScore.js";
import { WATCHLIST_PATH } from "../../src/data/countryList.js";
import { buildScoreUpdates, SCORE_UPDATES_PATH, scoreUpdateSummary, type ScoreMove, type ScoreUpdate } from "../../src/data/scoreUpdates.js";
import {
  NO_LISTING_CHANGES, SCORE_UPDATES_DESCRIPTION, SCORE_UPDATES_HEADING, SCORE_UPDATES_INTRO, SCORE_UPDATES_TITLE,
  scoreUpdateDescription, scoreUpdateHeading, scoreUpdateTitle,
} from "../../src/data/scoreUpdatesPage.js";
import { WATCHLIST_DESCRIPTION, WATCHLIST_HEADING, WATCHLIST_INTRO, WATCHLIST_PRIVACY, WATCHLIST_RULES, WATCHLIST_TITLE } from "../../src/data/watchlistPage.js";

type Escape = (text: string) => string;
const article = (escapeHtml: Escape, heading: string, body: string) =>
  `<div class="seo-doc"><div class="seo-doc__container"><article class="seo-doc__article"><h1 class="seo-doc__title">${escapeHtml(heading)}</h1><div class="seo-doc__body">${body}</div></article></div></div>`;

export function watchlistPage(escapeHtml: Escape, baseUrl: string) {
  const rules = WATCHLIST_RULES.map((rule) => `<h2>${escapeHtml(rule.heading)}</h2><p>${escapeHtml(rule.body)}</p>`).join("");
  return {
    path: WATCHLIST_PATH, title: WATCHLIST_TITLE, description: WATCHLIST_DESCRIPTION,
    keywords: "country risk monitoring, country risk alerts, FATF grey list alerts, sanctions change alerts, AML country watchlist",
    ogType: "website", breadcrumbLabel: "Country watchlist",
    bodyContent: article(escapeHtml, WATCHLIST_HEADING, `<p>${escapeHtml(WATCHLIST_INTRO)}</p><p>${escapeHtml(WATCHLIST_PRIVACY)}</p>${rules}<p>See the <a href="${SCORE_UPDATES_PATH}">monthly score updates</a>, <a href="/countries/changes">every change by date</a> or the <a href="/customer-check">customer check</a>.</p>`),
    jsonLd: {
      "@context": "https://schema.org", "@type": "WebApplication", name: "RegActions country watchlist", url: `${baseUrl}${WATCHLIST_PATH}`,
      description: WATCHLIST_DESCRIPTION, applicationCategory: "BusinessApplication", operatingSystem: "Any", isAccessibleForFree: true,
      publisher: { "@id": `${baseUrl}/#organization` },
    },
  };
}

function updateBody(escapeHtml: Escape, update: ScoreUpdate): string {
  const table = (moves: ScoreMove[]) => `<table><thead><tr><th>Country</th><th>Before</th><th>After</th><th>Risk level now</th><th>Why</th></tr></thead><tbody>${moves.map((move) =>
    `<tr><td><a href="${move.href}">${escapeHtml(move.name)}</a></td><td>${move.before.toFixed(1)}</td><td>${move.after.toFixed(1)}</td><td>${bandLabel(move.bandAfter)}</td><td>${escapeHtml(move.reason)}</td></tr>`).join("")}</tbody></table>`;
  const own = update.moves.filter((move) => !move.ourChange);
  const ours = update.moves.filter((move) => move.ourChange);
  return [
    `<p>Compares our scores on ${formatDate(update.from)} and ${formatDate(update.to)}.</p>`,
    `<h2>Scores that moved</h2>${own.length ? table(own) : "<p>No country’s score moved in these weeks.</p>"}`,
    ours.length ? `<h2>Moved because we changed our method</h2>${table(ours)}` : "",
    `<h2>List changes</h2>${update.listings.length ? `<ul>${update.listings.map((event) => `<li>${escapeHtml(event.title)}, ${formatDate(event.date)}</li>`).join("")}</ul>` : `<p>${NO_LISTING_CHANGES}</p>`}`,
    update.evaluationsWithoutMove.length ? `<h2>New evaluations, same score</h2><ul>${update.evaluationsWithoutMove.map((event) => `<li>${escapeHtml(event.title.split(":")[0])}. ${escapeHtml(event.detail)}</li>`).join("")}</ul>` : "",
  ].join("");
}

export function scoreUpdatePages(escapeHtml: Escape, baseUrl: string) {
  const updates = buildScoreUpdates();
  const latest = updates[0];
  if (!latest) return [];
  const months = `<h2>All months</h2><ul>${updates.map((update) => `<li><a href="${update.path}">${update.title}</a>: ${escapeHtml(scoreUpdateSummary(update))}</li>`).join("")}</ul><p><a href="/countries/changes">Every change by date</a> · <a href="/countries/methodology">How we score countries</a> · <a href="${WATCHLIST_PATH}">Watch your own countries</a></p>`;
  const keywords = "country risk score changes, country risk update, AML country risk monthly update, FATF evaluation score change";
  return [
    {
      path: SCORE_UPDATES_PATH, title: SCORE_UPDATES_TITLE, description: SCORE_UPDATES_DESCRIPTION, keywords, ogType: "website", dateModified: latest.to, breadcrumbLabel: "Score updates",
      bodyContent: article(escapeHtml, SCORE_UPDATES_HEADING, `<p>${escapeHtml(SCORE_UPDATES_INTRO)}</p><p><a href="${latest.path}">${latest.title}</a>: ${escapeHtml(scoreUpdateSummary(latest))}</p>${updateBody(escapeHtml, latest)}${months}`),
      jsonLd: { "@context": "https://schema.org", "@type": "CollectionPage", name: SCORE_UPDATES_HEADING, description: SCORE_UPDATES_DESCRIPTION, url: `${baseUrl}${SCORE_UPDATES_PATH}`, dateModified: latest.to, publisher: { "@id": `${baseUrl}/#organization` } },
    },
    ...updates.map((update) => ({
      path: update.path, title: scoreUpdateTitle(update), description: scoreUpdateDescription(update), keywords, ogType: "website", dateModified: update.to, breadcrumbLabel: update.title,
      bodyContent: article(escapeHtml, scoreUpdateHeading(update), `<p>${escapeHtml(scoreUpdateSummary(update))}</p>${updateBody(escapeHtml, update)}${months}`),
      jsonLd: { "@context": "https://schema.org", "@type": "Article", headline: scoreUpdateHeading(update), description: scoreUpdateDescription(update), url: `${baseUrl}${update.path}`, dateModified: update.to, author: { "@id": `${baseUrl}/#organization` }, publisher: { "@id": `${baseUrl}/#organization` } },
    })),
  ];
}
