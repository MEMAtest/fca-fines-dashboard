export interface ActivityPeriod {
  /** Inclusive ISO dates. */
  from: string;
  to: string;
  /** The same stretch a year earlier, or null when several years are chosen. */
  previous: { from: string; to: string } | null;
  grain: "month" | "year";
}

const iso = (date: Date) => date.toISOString().slice(0, 10);

function yearEarlier(date: Date) {
  const year = date.getUTCFullYear() - 1;
  const month = date.getUTCMonth();
  // 29 February has no match a year earlier, so use the last day of that month.
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

/** No year: the last 12 calendar months to today. One year: that year, up to today. Several years: from first to last. */
export function activityPeriod(years: number[], today: Date): ActivityPeriod {
  const now = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const capped = (date: Date) => (date > now ? now : date);
  if (years.length > 1) {
    return {
      from: `${Math.min(...years)}-01-01`,
      to: iso(capped(new Date(Date.UTC(Math.max(...years), 11, 31)))),
      previous: null,
      grain: "year",
    };
  }
  const from = years.length === 1
    ? new Date(Date.UTC(years[0], 0, 1))
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const to = years.length === 1 ? capped(new Date(Date.UTC(years[0], 11, 31))) : now;
  return { from: iso(from), to: iso(to), previous: { from: iso(yearEarlier(from)), to: iso(yearEarlier(to)) }, grain: "month" };
}
