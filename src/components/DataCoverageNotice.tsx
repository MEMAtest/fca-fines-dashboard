import { AlertCircle, Info } from "lucide-react";
import type { RegulatorCoverage } from "../data/regulatorCoverage.js";
import "../styles/data-coverage-notice.css";

interface DataCoverageNoticeProps {
  coverage: RegulatorCoverage;
  showWarning?: boolean;
  recordCount?: number;
}

export function DataCoverageNotice({
  coverage,
  showWarning = true,
  recordCount,
}: DataCoverageNoticeProps) {
  const displayedCount = recordCount ?? null;
  const isLowerConfidence =
    coverage.stage === "live" && coverage.operationalConfidence === "lower";
  const isLimitedSample = displayedCount !== null && displayedCount < 10;
  const isRecentWindow = coverage.earliestYear >= 2021;
  const shouldShowWarning =
    showWarning && (isLowerConfidence || isLimitedSample || isRecentWindow);
  const lowerConfidenceMessage =
    coverage.automationLevel === "curated_archive"
      ? "This regulator publishes decisions in separate official documents. Some older cases may be missing, so take care when comparing years."
      : coverage.automationLevel === "sparse_source"
        ? "This regulator publishes very few fines. One large fine can make a year look unusual."
        : coverage.automationLevel === "low_frequency"
          ? "This regulator publishes decisions irregularly. A gap in the records does not mean there were no cases."
        : "We have a limited history for this regulator. Take care when comparing years.";
  const modifierClass = shouldShowWarning
    ? isLowerConfidence
      ? "data-coverage--caution"
      : "data-coverage--warning"
    : "data-coverage--info";

  return (
    <div className={`data-coverage ${modifierClass}`}>
      <div className="data-coverage__icon">
        {shouldShowWarning ? <AlertCircle size={20} /> : <Info size={20} />}
      </div>
      <div className="data-coverage__content">
        <div className="data-coverage__header">
          <strong>Data Coverage: {coverage.years}</strong>
          <span className="data-coverage__badge">
            {displayedCount === null ? "Current count unavailable" : `${displayedCount.toLocaleString()} enforcement actions`}
          </span>
        </div>
        <p className="data-coverage__note">
          Based on official regulator publications. Coverage is reviewed
          regularly, with source evidence linked from individual actions where
          available.
        </p>
        {isLowerConfidence && (
          <p className="data-coverage__warning-text">
            {lowerConfidenceMessage}
          </p>
        )}
        {isLimitedSample && (
          <p className="data-coverage__warning-text">
            Small sample size ({displayedCount} actions). Statistics may not yet
            be fully representative.
          </p>
        )}
        {!isLowerConfidence && !isLimitedSample && isRecentWindow && (
          <p className="data-coverage__warning-text">
            Our records begin in{" "}
            {coverage.earliestYear}. Earlier decisions may be
            missing.
          </p>
        )}
      </div>
    </div>
  );
}
