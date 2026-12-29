import { scoreUpdateSummary, type ScoreUpdate } from "./scoreUpdates.js";

export const SCORE_UPDATES_HEADING = "Monthly country score updates";
export const SCORE_UPDATES_INTRO = "Every country score that moved, what it was, what it is now, and why. We record all scores each Monday, so nothing is added later.";
export const SCORE_UPDATES_TITLE = "Country Risk Score Updates by Month | RegActions";
export const SCORE_UPDATES_DESCRIPTION = "A dated monthly record of every RegActions country risk score that moved, with the score before and after and the reason.";
export const NO_LISTING_CHANGES = "No country joined or left the FATF, EU or sanctions lists we track in these weeks.";

export const scoreUpdateHeading = (update: ScoreUpdate) => `Country score update: ${update.title}`;
export const scoreUpdateTitle = (update: ScoreUpdate) => `Country Risk Score Changes, ${update.title} | RegActions`;
export function scoreUpdateDescription(update: ScoreUpdate): string {
  const names = update.moves.slice(0, 3).map((move) => move.name);
  return `${scoreUpdateSummary(update)}${names.length ? ` Includes ${names.join(", ")}.` : ""} Scores before and after, with the reason for each.`;
}
