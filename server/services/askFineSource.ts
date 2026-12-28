/**
 * Amounts that are fines because of where they come from, whatever the notice says.
 *
 * Broad wording rules miss them: "Public statement relating to Enforcement
 * Action" is how Ireland titles a €24.5 million fine, and Turkey's records come
 * from its official list of administrative fines but are written in Turkish.
 * An amount from any other regulator may be redress, a debt or repaid profit,
 * so it still needs wording that says it is a fine.
 */
export const FINES_BY_SOURCE = ["SPK", "TWFSC", "ECB", "CBUAE", "CBI"];
const text = "concat_ws(' ',breach_type,summary)";
const SAYS: Record<string, string> = {
  // "Zwangsgeld angedroht" is only a threat, often against someone other than the company named.
  BaFin: `${text} ~* 'bu(ß|ss)geld|geldbu(ß|ss)e|ordnungsgeld|(administrative|disciplinary) fines?'`,
  // The figure has to be the one in the notice: some stored ones were misread.
  FINFSA: `${text} ~* ('penalty payments? of EUR ' || replace(to_char(amount_original,'FM999,999,999,999'),',','[, ]') || '([^0-9,]|$)') AND breach_type !~* 'appeal'`,
  FTNO: `amount_original >= 1000 AND ${text} ~* 'overtredelsesgebyr'`,
  // A "bødeforelæg" is an offer until it is accepted or paid.
  FTDK: `${text} ~* 'bødeforelæg' AND ${text} ~* 'accepteret|vedtaget|vedtog|betalte'`,
  ASIC: `${text} ~* '\\ypa(y|ys|id)\\y.{0,60}\\y(penalt(y|ies)|infringement notices?)\\y'`,
  HKMA: `${text} ~* 'pecuniary penalt'`,
  AMF: `${text} ~* 'imposed financial penalt' AND ${text} !~* 'penalties of between'`,
};
export const FINE_BY_SOURCE_SQL = `(trusted_amount_gbp>0 AND requires_amount_review IS NOT TRUE AND CASE
 WHEN regulator IN (${FINES_BY_SOURCE.map((code) => `'${code}'`).join(",")}) THEN true
 ${Object.entries(SAYS).map(([code, rule]) => `WHEN regulator='${code}' THEN ${rule}`).join("\n ")}
 ELSE false END)`;

/** The same notice stored twice: an ECB index line beside its PDF, or BaFin's English page beside the German one. */
const address = "coalesce(nullif(notice_url,''),source_url,'')";
const page = `regexp_replace(${address},'^.*/|(_en|_1)?\\.html.*$','','g')`;
export const REPEATED_NOTICE_SQL = `(CASE
 WHEN regulator='ECB' AND notice_url LIKE '%.html' THEN (lower(trim(firm_individual)),date_issued,amount_original) IN
 (SELECT lower(trim(firm_individual)),date_issued,amount_original FROM public.all_regulatory_fines_trusted WHERE regulator='ECB' AND notice_url LIKE '%.pdf' AND amount_original IS NOT NULL)
 WHEN regulator='BaFin' AND ${address} LIKE '%\\_en.html%' THEN (${page},amount_original) IN
 (SELECT ${page},amount_original FROM public.all_regulatory_fines_trusted WHERE regulator='BaFin' AND ${address} LIKE '%.html%' AND ${address} NOT LIKE '%\\_en.html%' AND amount_original IS NOT NULL)
 ELSE false END) IS NOT TRUE`;
