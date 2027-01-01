/** Our own articles on FCA fines, so a page about a fine can point to the one that explains it. */
import { BLOG_ARTICLE_INDEX } from "./blogArticleIndex.js";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const YEARS = { first: 2013, last: 2026 };

export interface FcaReview { href: string; title: string }

const monthReview = (year: number, month: number): FcaReview | null => {
  const found = BLOG_ARTICLE_INDEX.find((article) => article.slug === `fca-fines-${MONTHS[month - 1]}-${year}`);
  return found ? { href: `/blog/${found.slug}`, title: found.title } : null;
};

export function fcaYearReview(year: number): FcaReview | null {
  return year >= YEARS.first && year <= YEARS.last
    ? { href: `/blog/fca-fines-${year}-annual-review`, title: `FCA fines ${year}: the full-year review` }
    : null;
}

/** The article on the month a fine was issued, or else the review of its year. */
export function fcaReviewFor(dateIssued: string | null | undefined): FcaReview | null {
  const parsed = new Date(dateIssued ?? "");
  if (Number.isNaN(parsed.getTime())) return null;
  const [, year, month] = /^(\d{4})-(\d{2})/.exec(dateIssued ?? "") ?? /^(\d{4})-(\d{2})/.exec(parsed.toISOString()) ?? [];
  return year ? monthReview(Number(year), Number(month)) ?? fcaYearReview(Number(year)) : null;
}

/** Our newest review of other regulators' fines, for the page of each regulator it covers. Update both lines each month. */
const WORLD_REVIEW = "regulatory-roundup-december-2026";
const IN_WORLD_REVIEW = new Set(["FSS", "AUSTRAC", "FSCA", "SEC", "AMF", "ACPR", "FISE", "FINFSA", "CBI", "CVM", "AFM", "FSMA", "SFC"]);

export function worldReviewFor(code: string): FcaReview | null {
  const found = IN_WORLD_REVIEW.has(code) ? BLOG_ARTICLE_INDEX.find((article) => article.slug === WORLD_REVIEW) : undefined;
  return found ? { href: `/blog/${found.slug}`, title: found.title } : null;
}

/** The newest month we have written up, in this year or the given one. */
export function latestFcaMonthReview(year?: number): FcaReview | null {
  for (let y = year ?? YEARS.last + 1; y >= (year ?? YEARS.last); y -= 1) {
    for (let month = 12; month >= 1; month -= 1) {
      const found = monthReview(y, month);
      if (found) return found;
    }
  }
  return null;
}
