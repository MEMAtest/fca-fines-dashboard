const names = new Intl.DisplayNames(["en-GB"], { type: "region" });

/** A country's name from the two-letter code a visit arrives with. */
export function countryLabel(code: string | null | undefined): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "Not known";
  return (names.of(code) ?? code).replace(/ SAR China$/, "");
}
