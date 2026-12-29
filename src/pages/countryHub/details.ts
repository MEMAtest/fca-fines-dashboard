/** Everything that opens over the country page instead of making it longer. */
import type { ActivityId } from "./treatmentPlan.js";

export type WatchTab = "watchpoints" | "recent" | "settings";
export type Detail =
  | { kind: "calculation" }
  | { kind: "assessment"; pillar: string }
  | { kind: "ownership" }
  | { kind: "indicators" }
  | { kind: "source"; id: string }
  | { kind: "watch"; tab: WatchTab }
  | { kind: "check"; activity: ActivityId; id: string }
  | { kind: "guidance"; part: "controls" | "triggers" | "why" }
  | { kind: "onboarding" }
  | { kind: "figures" }
  | { kind: "regulators" }
  | { kind: "crime" }
  | { kind: "conflict" }
  | { kind: "research" }
  | { kind: "own" }
  | { kind: "rules" };

export type OpenDetail = (detail: Detail) => void;

export type ProfileTab = "overview" | "drivers" | "treatment" | "evidence";
export interface Place { tab: ProfileTab; view?: string; detail?: Detail }

/** Addresses people may have saved or linked to before the report became one screen per tab. */
const PLACES: Record<string, Place> = {
  onboarding: { tab: "overview", detail: { kind: "onboarding" } },
  "email-me": { tab: "overview", detail: { kind: "watch", tab: "settings" } },
  "cx-sec-score": { tab: "drivers" },
  "cx-sec-drivers": { tab: "drivers" },
  "cx-sec-decision": { tab: "drivers", view: "trend" },
  "cx-sec-sector": { tab: "drivers", view: "sectors" },
  "cx-sec-treatment": { tab: "treatment" },
  "cx-sec-consider": { tab: "treatment", detail: { kind: "guidance", part: "why" } },
  rules: { tab: "treatment", detail: { kind: "rules" } },
  controls: { tab: "treatment", detail: { kind: "guidance", part: "controls" } },
  "edd-triggers": { tab: "treatment", detail: { kind: "guidance", part: "triggers" } },
  "activity-customer-onboarding": { tab: "treatment", view: "onboarding" },
  "activity-payments-and-transactions": { tab: "treatment", view: "payments" },
  "activity-trade-and-export-activity": { tab: "treatment", view: "trade" },
  "activity-corporate-clients": { tab: "treatment", view: "corporate" },
  "activity-ongoing-monitoring": { tab: "treatment", view: "monitoring" },
  "evidence-sources": { tab: "evidence" },
  methodology: { tab: "evidence", view: "methodology" },
  "local-enforcement": { tab: "evidence", view: "enforcement" },
  "regulatory-signal-heading": { tab: "evidence", view: "regulators" },
  "cx-sec-crime": { tab: "evidence", view: "context", detail: { kind: "crime" } },
  "cx-sec-conflict": { tab: "evidence", view: "context", detail: { kind: "conflict" } },
};
export const placeForHash = (hash: string): Place | undefined =>
  Object.prototype.hasOwnProperty.call(PLACES, hash) ? PLACES[hash] : undefined;
