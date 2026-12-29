import { PUBLIC_REGULATOR_NAV_ITEMS } from "./regulatorCoverage.js";

/**
 * The regulators Ask answers for: every one with its own page, plus the ICO, the CMA and the Bank of
 * England. The ICO also acts without fining, so its records say which it was. Its enforcement notices are stored under PRA, but a few, such as
 * Vocalink's, come from the Bank itself, so both names are always shown.
 */
export const BANK_OF_ENGLAND = "Bank of England (PRA)";
export const ASK_REGULATORS: readonly Pick<(typeof PUBLIC_REGULATOR_NAV_ITEMS)[number], "code" | "name" | "fullName" | "country" | "countryCode" | "region">[] = [
  ...PUBLIC_REGULATOR_NAV_ITEMS,
  { code: "PRA", name: "PRA", fullName: "Prudential Regulation Authority", country: "United Kingdom", countryCode: "GB", region: "UK" },
  { code: "CMA", name: "CMA", fullName: "Competition and Markets Authority", country: "United Kingdom", countryCode: "GB", region: "UK" },
  { code: "ICO", name: "ICO", fullName: "Information Commissioner’s Office", country: "United Kingdom", countryCode: "GB", region: "UK" },
];
export const ASK_REGULATOR_CODES = ASK_REGULATORS.map((regulator) => regulator.code);
