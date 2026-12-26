import type { FinesWorkspaceView } from "../pages/FinesWorkspace.js";
import { formatBreachCategory } from "./labelConversion.js";
import type { buildBreakdown, buildMonthlyTrend } from "./workspaceAnalytics.js";

/** Page title and description for each view of the fines pages. */
export function finesPageSeo(view: FinesWorkspaceView) {
  return view === "overview"
    ? {
        title: "Regulatory Fines Database | Global Enforcement Actions | RegActions",
        description: "Search the RegActions regulatory fines database: compare financial penalties, enforcement actions, breach themes and official source evidence across global regulators.",
        keywords: "regulatory fines, regulatory fines database, financial regulatory penalties, enforcement actions, fines tracker",
      }
    : view === "actions"
      ? {
          title: "Regulatory Enforcement Actions | Search Fines by Regulator | RegActions",
          description: "Search source-linked regulatory enforcement actions by regulator, jurisdiction, year, firm and breach theme across the RegActions evidence base.",
          keywords: "regulatory enforcement actions, enforcement fines, regulator penalties, financial enforcement database",
        }
      : view === "analytics"
        ? {
            title: "Regulatory Fines Analytics | Trends, Themes and Penalties | RegActions",
            description: "Analyse regulatory fines by year, regulator, sector and breach theme, with transparent totals and source-linked enforcement evidence.",
            keywords: "regulatory fines analytics, enforcement trends, regulatory penalty analysis, fines by regulator",
          }
        : {
            title: "Compare Regulatory Fines | Enforcement Benchmarks | RegActions",
            description: "Compare regulatory fines and enforcement activity across years, regulators and breach themes using the RegActions public evidence base.",
            keywords: "compare regulatory fines, regulatory enforcement comparison, regulator benchmarks, penalty comparison",
          };
}

/** One sentence when a single month carries much of the total, otherwise null. */
export function describeMonthlyPeak(monthly: ReturnType<typeof buildMonthlyTrend>) {
  if (monthly.length < 2) return null;
  const windowTotal = monthly.reduce((sum, point) => sum + point.amount, 0);
  if (windowTotal <= 0) return null;
  const peak = monthly.slice().sort((left, right) => right.amount - left.amount)[0];
  const share = (peak.amount / windowTotal) * 100;
  if (share < 15) return null;
  return `${peak.label} carries ${share.toFixed(0)}% of the ${monthly.length}-month total shown here, so look at the number of actions as well as the value.`;
}

/** Which theme leads by value and which by number of actions. */
export function describeLeadingThemes(themes: ReturnType<typeof buildBreakdown>) {
  if (themes.length < 2) return null;
  const byValue = themes[0];
  const byVolume = themes.slice().sort((left, right) => right.count - left.count)[0];
  if (!byValue || !byVolume) return null;
  if (byValue.label === byVolume.label) {
    return `${formatBreachCategory(byValue.label)} has both the largest total fines and the most actions here.`;
  }
  return `${formatBreachCategory(byValue.label)} has the largest total fines, but ${formatBreachCategory(byVolume.label)} has the most actions.`;
}
