/** Figures and dates as the home page shows them. */
/**
 * Render a formatted figure with a tightened decimal point.
 *
 * The display figures are IBM Plex Mono, where the period occupies a full
 * character advance. At 4rem with -0.045em tracking the digits sit tight
 * together and the separator does not, so "£55.53bn" reads on the page as
 * "£55 . 53bn" — it looks like a spacing bug rather than a decimal.
 *
 * Only the two display sizes need this. At ticker and table sizes the mono
 * advance is not noticeable, and evenly-spaced figures are the point of using
 * a mono face there.
 */
export function Figure({ value }: { value: string }) {
  const at = value.indexOf('.');
  if (at < 0) return <>{value}</>;
  return (
    <>
      {value.slice(0, at)}
      <span className="figure-decimal">.</span>
      {value.slice(at + 1)}
    </>
  );
}

export const gbpCompact = (amount: number): string => {
  if (amount >= 1_000_000_000) return `£${(amount / 1_000_000_000).toFixed(2)}bn`;
  if (amount >= 1_000_000) return `£${(amount / 1_000_000).toFixed(1)}m`;
  if (amount >= 1_000) return `£${(amount / 1_000).toFixed(0)}k`;
  return `£${amount.toFixed(0)}`;
};

export const gbpFull = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
export const compactCount = new Intl.NumberFormat('en-GB');

export function formatShortDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
