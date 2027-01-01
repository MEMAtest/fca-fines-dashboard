import type { PageSeo } from "./pageSeo.js";
import { firstToFit } from "../utils/searchListing.js";

/**
 * Titles and descriptions for regulator pages. Kept apart from pageSeo.ts, which needs
 * every country's evidence, so a regulator page does not download it.
 */

/** Totals leave out court fines, as the FCA's own page does. Omitted until they are known. */
export function fcaSeo(
  year: number,
  totals?: { count: number; amount: number } | null,
  lastYear?: { count: number; amount: number } | null,
): PageSeo {
  // Until the first fine of a new year, people still search for the year just ended.
  if (!totals?.count && lastYear?.count) {
    return {
      title: `FCA Fines ${year - 1} and ${year}: Latest Fines and Full List`,
      description: `The FCA issued ${lastYear.count} fines worth £${lastYear.amount.toLocaleString("en-GB", { maximumFractionDigits: 0 })} in ${year - 1}, and none yet in ${year}. See who was fined, how much and why, with each Final Notice.`,
    };
  }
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
    title: coverage.seoTitle ?? firstToFit(`${coverage.fullName} (${code}) Fines and Enforcement`, `${code} Fines and Enforcement Actions: Full List and Totals`),
    description: coverage.seoDescription
      ?? `${code} fines and enforcement actions, ${coverage.years}: who was fined, how much and why, with notices from the ${coverage.fullName.replace(/^The |\s*\(.*\)$/g, "")}.`,
  };
}

interface FinedFirm { fineCount: number; totalAmount: number }
const pounds = (amount: number) => `£${amount.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
const fines = (count: number) => `${count} FCA ${count === 1 ? "Fine" : "Fines"}`;

/** /fca-fines/firms/:slug */
export function fcaFirmSeo(firm: FinedFirm & { firm: string }): PageSeo {
  return {
    title: firstToFit(`${firm.firm}: ${fines(firm.fineCount)}, ${pounds(firm.totalAmount)} | RegActions`, `${firm.firm}: ${fines(firm.fineCount)}, ${pounds(firm.totalAmount)}`, `${fines(firm.fineCount)}, ${pounds(firm.totalAmount)}: ${firm.firm}`),
    description: `The FCA has fined ${firm.firm} ${pounds(firm.totalAmount)} in ${firm.fineCount} ${firm.fineCount === 1 ? "case" : "cases"}. See when, how much and why, with links to the official notices.`,
  };
}

/** /firms/:slug */
export function firmSeo(firm: FinedFirm & { name: string }): PageSeo {
  return {
    title: firstToFit(`${firm.name} Enforcement History: ${fines(firm.fineCount)}`, `${firm.name}: Enforcement History`, firm.name),
    description: `${firm.name} has ${firm.fineCount} FCA ${firm.fineCount === 1 ? "fine" : "fines"} on record, totalling ${pounds(firm.totalAmount)}. See the dates, the reasons and the largest fine.`,
  };
}
