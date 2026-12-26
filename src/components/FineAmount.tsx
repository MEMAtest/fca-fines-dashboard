import { ENFORCEMENT_OUTCOME_LABELS } from "../data/enforcementOutcomes.js";
import type { FineRecord } from "../types.js";
import { describeFineAmount } from "../utils/fineAmountLabel.js";

interface FineAmountProps {
  record: FineRecord;
  currency?: string;
}

export function actionLabel(record: FineRecord) {
  if (record.record_class === "proceeding") return "Proceeding";
  if (record.record_class === "regulatory_alert") return "Alert";
  if (record.record_class === "informational_notice") return "Notice";
  if (record.primary_outcome && record.primary_outcome !== "other") return ENFORCEMENT_OUTCOME_LABELS[record.primary_outcome];
  if (record.publication_type === "decision_order") return "Decision or order";
  if (!record.requires_amount_review && (record.monetary_penalty_status === "disclosed" || record.monetary_penalty_status === "undisclosed")) return "Fine";
  return "Regulatory action";
}
export function FineAmount({ record, currency = "GBP" }: FineAmountProps) {
  const { state, value } = describeFineAmount(record, currency);

  return (
    <strong
      className={`workspace-fine workspace-fine--${state}`}
      aria-label={state === "disclosed" ? `Disclosed fine: ${value}` : value}
    >
      {value}
    </strong>
  );
}
