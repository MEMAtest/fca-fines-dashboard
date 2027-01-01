// The FCA's annual lists include these court outcomes (two people in 2026, two in
// 2025) but leave them out of the regulator-issued total. The press releases report
// court sentences, not FCA-imposed penalties. Keep the cases in enforcement search.
export const FCA_COURT_OUTCOME_SOURCE_PATHS: readonly string[] = [
  "https://www.fca.org.uk/news/press-releases/geordie-shore-star-illegal-finfluencer-sentenced-promoting-high-risk-investments-social-media",
  "https://www.fca.org.uk/news/press-releases/individual-fined-data-protection-breach-and-acquitted-fraud-offence",
  "https://www.fca.org.uk/news/press-releases/individual-convicted-and-fined-data-protection-breach",
];

export function isFcaCourtOutcome(record: {
  source_url?: string | null;
  final_notice_url?: string | null;
  official_publication_url?: string | null;
}): boolean {
  return [record.source_url, record.final_notice_url, record.official_publication_url].some((url) =>
    url && FCA_COURT_OUTCOME_SOURCE_PATHS.includes(url.toLowerCase().split(/[?#]/, 1)[0].replace(/\/+$/, "")),
  );
}
