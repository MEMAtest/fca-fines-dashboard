import type { PageSeo } from "./pageSeo.js";

/**
 * Titles and descriptions for regulator pages. Kept apart from pageSeo.ts, which needs
 * every country's evidence, so a regulator page does not download it.
 */

/** Totals leave out court fines, as the FCA's own page does. Omitted until they are known. */
export function fcaSeo(year: number, totals?: { count: number; amount: number } | null): PageSeo {
  return {
    title: `FCA Fines ${year}: Latest Fines, Total and Full List | RegActions`,
    description: `${totals?.count
      ? `The FCA has issued ${totals.count} ${totals.count === 1 ? "fine" : "fines"} worth £${totals.amount.toLocaleString("en-GB", { maximumFractionDigits: 0 })} in ${year}.`
      : `Every FCA fine in ${year}, with the running total.`} See who was fined, how much and why, with links to each Final Notice and every year since 2013.`,
  };
}

/** Every other regulator page. */
export function regulatorSeo(code: string, coverage: { fullName: string; years: string; seoTitle?: string; seoDescription?: string }): PageSeo {
  return {
    title: coverage.seoTitle ?? `${code} Fines Database | ${coverage.fullName} Enforcement Actions`,
    description: coverage.seoDescription
      ?? `Track ${coverage.fullName} (${code}) fines and enforcement actions from ${coverage.years}: who was fined, how much and why, with links to the official notices.`,
  };
}
