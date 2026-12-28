/**
 * Amounts that are fines because of where they come from, whatever the notice says.
 *
 * Broad wording rules miss them: "Public statement relating to Enforcement
 * Action" is how Ireland titles a €24.5 million fine, and Turkey's records come
 * from its official list of administrative fines but are written in Turkish.
 * An amount from any other regulator may be redress, a debt or repaid profit,
 * so it still needs wording that says it is a fine.
 */
export const FINES_BY_SOURCE = ["SPK", "TWFSC", "ECB", "BaFin", "CBUAE", "CBI"];
const text = "concat_ws(' ',breach_type,summary)";
const SAYS: Record<string, string> = {
  // The figure has to be the one in the notice: some stored ones were misread.
  FINFSA: `${text} ~* ('penalty payments? of EUR ' || replace(to_char(amount_original,'FM999,999,999,999'),',','[, ]') || '([^0-9,]|$)')`,
  FTNO: `amount_original >= 1000 AND ${text} ~* 'overtredelsesgebyr'`,
  FTDK: `${text} ~* 'bødeforelæg'`,
  ASIC: `${text} ~* '\\ypa(y|ys|id)\\y.{0,60}\\y(penalt(y|ies)|infringement notices?)\\y'`,
  HKMA: `${text} ~* 'pecuniary penalt'`,
  AMF: `${text} ~* 'imposed financial penalt'`,
};
export const FINE_BY_SOURCE_SQL = `(trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE AND CASE
 WHEN regulator IN (${FINES_BY_SOURCE.map((code) => `'${code}'`).join(",")}) THEN true
 ${Object.entries(SAYS).map(([code, rule]) => `WHEN regulator='${code}' THEN ${rule}`).join("\n ")}
 ELSE false END)`;
