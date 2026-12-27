import type { FinesWorkspaceView } from "../pages/FinesWorkspace.js";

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
