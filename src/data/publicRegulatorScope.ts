import type { RegulatorCoverage } from "./regulatorCoverage.js";

const SCOPE_BY_REGULATOR: Readonly<Record<string, string>> = {
  CNBV: "Includes published fines, reprimands, suspensions and other decisions in Mexico's sanctions register. Other enforcement notices are not included.",
  FDIC: "Includes published FDIC decisions and orders with named respondents from 1989 onwards. It does not include orders whose respondents are unnamed.",
  FSS: "Includes published inspection sanctions from South Korea's Financial Supervisory Service. Older cases are not a complete history, and a blank amount does not mean there was no fine.",
  GHSEC: "Includes published licence actions and penalties from the latest available quarterly newsletter we cover. Older newsletters are not included, so this is not a complete penalty history.",
  OJK: "Includes published capital-markets fines against named firms or individuals. It does not include banking, insurance or fintech enforcement, or non-monetary actions.",
};

export function publicRegulatorScope(coverage: Pick<RegulatorCoverage, "code" | "fullName">): string {
  return SCOPE_BY_REGULATOR[coverage.code] ?? `Browse the ${coverage.fullName} enforcement records we track. This may not include every notice; open a case to see its source where available.`;
}
