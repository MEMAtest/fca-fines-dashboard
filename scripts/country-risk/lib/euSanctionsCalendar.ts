const brussels = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels", calendar: "iso8601", numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
});

// EU Sanctions Map timestamps encode Brussels calendar days, often the previous
// evening in UTC. A bare calendar date is already a day, not a UTC instant.
export function euSanctionsDay(value: string): string {
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/;
  const day = typeof value === "string" && iso.exec(value)?.[1];
  const instant = day ? Date.parse(value) : NaN;
  // JS silently normalises some impossible dates (e.g. 31 April).
  if (!day || day.startsWith("0000") || !Number.isFinite(instant) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error("Invalid EU sanctions calendar date or unzoned timestamp");
  }
  if (day === value) return day;
  const parts = Object.fromEntries(brussels.formatToParts(instant).map(({ type, value }) => [type, value]));
  return [parts.year.padStart(4, "0"), parts.month, parts.day].join("-");
}

// Start the review on the inventory date. It proves neither termination nor renewal.
export function euInventoryExpiry(expiration: string | null, retrievedAt: string) {
  const captured = euSanctionsDay(retrievedAt);
  const legalEffectiveTo = expiration === null ? null : euSanctionsDay(expiration);
  return { legalEffectiveTo, expirationReviewRequired: legalEffectiveTo !== null && legalEffectiveTo <= captured };
}
