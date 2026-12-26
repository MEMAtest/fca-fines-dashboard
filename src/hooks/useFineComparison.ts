import { useEffect, useState } from "react";
import { fetchUnifiedOverview, type UnifiedOverviewParams } from "../api.js";
import type { FineRecord } from "../types.js";
import { fetchWorkspaceRecords } from "../utils/fetchWorkspaceRecords.js";
import { formatBreachCategory } from "../utils/labelConversion.js";
import { getRecordThemes } from "../utils/workspaceAnalytics.js";

export interface ComparisonSummary {
  key: string;
  dimension: string;
  label: string;
  selection: {
    year?: number;
    regulator?: string;
    theme?: string;
  };
  records: FineRecord[];
  metrics: {
    count: number;
    total: number;
  };
}

interface FineComparisonScope {
  country: string;
  query: string;
  outcome: string;
  regulator: string;
  sector: string;
  theme: string;
  periodYears: number[];
  selectedYears: number[];
  selectedRegulators: string[];
  selectedThemes: string[];
}

/** Loads the records and exact totals behind the side-by-side comparison. */
export function useFineComparison({
  country, query, outcome, regulator, sector, theme, periodYears, selectedYears, selectedRegulators, selectedThemes,
}: FineComparisonScope) {
  const [comparisonRecords, setComparisonRecords] = useState<FineRecord[]>([]);
  const [comparisonTotal, setComparisonTotal] = useState(0);
  const [comparisonTruncated, setComparisonTruncated] = useState(false);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonSummaries, setComparisonSummaries] = useState<ComparisonSummary[]>([]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const hasSelection =
      selectedYears.length > 0 ||
      selectedRegulators.length > 0 ||
      selectedThemes.length > 0;

    if (!hasSelection) {
      setComparisonRecords([]);
      setComparisonTotal(0);
      setComparisonTruncated(false);
      setComparisonSummaries([]);
      setComparisonLoading(false);
      return () => {
        active = false;
      };
    }

    const years = selectedYears.length
      ? selectedYears
      : periodYears.length
        ? periodYears
        : undefined;
    const regulatorsForComparison = selectedRegulators.length
      ? selectedRegulators
      : regulator !== "All"
        ? regulator.split(",")
        : undefined;
    const themesForComparison = selectedThemes.length
      ? selectedThemes
      : theme !== "All"
        ? theme.split(",")
        : undefined;
    const shared: Omit<UnifiedOverviewParams, "year" | "regulator" | "breachCategory"> = {
      country: country !== "All" ? country : undefined,
      sector: sector !== "All" ? sector : undefined,
      q: query || undefined,
      outcome: outcome !== "All" ? outcome : undefined,
      currency: "GBP",
      includeSourceCheck: false,
    };
    const descriptors: Array<Omit<ComparisonSummary, "metrics" | "records">> = [
      ...selectedYears.map((selectedYear) => ({
        key: `year-${selectedYear}`,
        dimension: "Year",
        label: String(selectedYear),
        selection: { year: selectedYear },
      })),
      ...selectedRegulators.map((selectedRegulator) => ({
        key: `regulator-${selectedRegulator}`,
        dimension: "Regulator",
        label: selectedRegulator,
        selection: { regulator: selectedRegulator },
      })),
      ...selectedThemes.map((selectedTheme) => ({
        key: `theme-${selectedTheme}`,
        dimension: "Theme",
        label: formatBreachCategory(selectedTheme),
        selection: { theme: selectedTheme },
      })),
    ];

    setComparisonLoading(true);
    Promise.all([
      fetchWorkspaceRecords({
        regulator: regulatorsForComparison,
        country: shared.country,
        year: years,
        breachCategory: themesForComparison,
        sector: shared.sector,
        q: shared.q,
        outcome: shared.outcome,
        sortBy: "date_issued",
        order: "desc",
      }, "GBP", 10000, { signal: controller.signal }),
      Promise.all(
        descriptors.map((descriptor) =>
          fetchUnifiedOverview({
            ...shared,
            year: descriptor.selection.year ?? years,
            regulator: descriptor.selection.regulator
              ? [descriptor.selection.regulator]
              : regulatorsForComparison,
            breachCategory: descriptor.selection.theme
              ? [descriptor.selection.theme]
              : themesForComparison,
          }),
        ),
      ),
    ])
      .then(([recordResult, summaryResults]) => {
        if (!active) return;
        setComparisonRecords(recordResult.records);
        setComparisonTotal(recordResult.total);
        setComparisonTruncated(recordResult.truncated);
        setComparisonSummaries(
          descriptors.map((descriptor, index) => ({
            ...descriptor,
            metrics: {
              count: summaryResults[index]?.metrics.count ?? 0,
              total: summaryResults[index]?.metrics.total ?? 0,
            },
            records: recordResult.records.filter((record) => {
              if (
                descriptor.selection.year &&
                record.year_issued !== descriptor.selection.year
              ) return false;
              if (
                descriptor.selection.regulator &&
                record.regulator !== descriptor.selection.regulator
              ) return false;
              if (
                descriptor.selection.theme &&
                !getRecordThemes(record).includes(descriptor.selection.theme)
              ) return false;
              return true;
            }),
          })),
        );
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setComparisonRecords([]);
        setComparisonTotal(0);
        setComparisonTruncated(false);
        setComparisonSummaries([]);
      })
      .finally(() => {
        if (active) setComparisonLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    country,
    query,
    outcome,
    regulator,
    sector,
    selectedRegulators,
    selectedThemes,
    selectedYears,
    theme,
    periodYears,
  ]);

  return { comparisonRecords, comparisonTotal, comparisonTruncated, comparisonSummaries, comparisonLoading };
}
