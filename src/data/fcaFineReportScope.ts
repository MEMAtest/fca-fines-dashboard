// The FCA's annual list includes these two court outcomes but excludes them
// from its regulator-issued total. The shared press release reports the court
// sentences, not FCA-imposed penalties. Keep both cases in enforcement search.
export const FCA_COURT_OUTCOME_SOURCE_PATHS: readonly string[] = [
  "https://www.fca.org.uk/news/press-releases/geordie-shore-star-illegal-finfluencer-sentenced-promoting-high-risk-investments-social-media",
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
