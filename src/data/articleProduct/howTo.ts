import { REGULATOR_COUNT } from "../../constants/site.js";

const STEPS: Array<[string, string]> = [
  ["Open the fines database", "Go to regactions.com/fines to see published enforcement penalties."],
  ["Search by firm", "Use the search bar to find fines by firm or individual name."],
  ["Filter by year", "Pick a year to see the fines issued in that period."],
  ["Filter by subject", "Pick a subject such as anti-money laundering or market abuse."],
  ["Filter by amount", "Set a minimum and maximum amount to find the largest or smallest penalties."],
  ["Export the results", "Sign in with your work email, then download the filtered results as a CSV file."],
];

/** For the "how to search" guide. */
export const databaseHowToSchema = () => ({
  "@context": "https://schema.org", "@type": "HowTo",
  name: "How to search the regulatory fines database",
  description: `How to search and filter published fines from ${REGULATOR_COUNT} financial regulators on RegActions.`,
  step: STEPS.map(([name, text], index) => ({ "@type": "HowToStep", position: index + 1, name, text })),
});
