/**
 * Amounts that are fines because of where they come from, whatever the notice says.
 *
 * Broad wording rules miss them: "Public statement relating to Enforcement
 * Action" is how Ireland titles a €24.5 million fine, and Turkey's records come
 * from its official list of administrative fines but are written in Turkish.
 * The French, Czech, Spanish, Belgian and Indian scrapers read an amount only from the
 * sentence that orders the penalty, or states the sum paid to settle it.
 * An amount from any other regulator may be redress, a debt or repaid profit,
 * so it still needs wording that says it is a fine.
 */
export const FINES_BY_SOURCE = ["SPK", "TWFSC", "ECB", "CBUAE", "CBI", "ACPR", "CNBCZ", "CNMV", "FSMA", "SEBI"];
const text = "concat_ws(' ',breach_type,summary)";
const SAYS: Record<string, string> = {
  // "Zwangsgeld angedroht" is only a threat, often against someone other than the company named.
  BaFin: `${text} ~* 'bu(ß|ss)geld|geldbu(ß|ss)e|ordnungsgeld|(administrative|disciplinary) fines?'`,
  // A later court ruling on a penalty repeats it.
  FINFSA: `${text} ~* 'penalty payments?' AND breach_type !~* 'appeal'`,
  FTNO: `amount_original >= 1000 AND ${text} ~* 'overtredelsesgebyr'`,
  // Written by our reader of the CMVM's register. Older amounts came from news items and are less sure.
  CMVM: `${text} ~* 'the cmvm fined'`,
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

/** Some BaFin records carry the heading of its news page in front of the name. */
const PRESS = "Aktuelles & Presse - ";
/** The same notice stored twice: an ECB index line beside its PDF, BaFin's English page beside the German one, or a name with that heading. */
const address = "coalesce(nullif(notice_url,''),source_url,'')";
const page = `regexp_replace(${address},'^.*/|(_en|_1)?\\.html.*$','','g')`;
export const REPEATED_NOTICE_SQL = `(CASE
 WHEN regulator='ECB' AND notice_url LIKE '%.html' THEN (lower(trim(firm_individual)),date_issued,amount_original) IN
 (SELECT lower(trim(firm_individual)),date_issued,amount_original FROM public.all_regulatory_fines_trusted WHERE regulator='ECB' AND notice_url LIKE '%.pdf' AND amount_original IS NOT NULL)
 WHEN regulator='BaFin' AND ${address} LIKE '%\\_en.html%' THEN (${page},amount_original) IN
 (SELECT ${page},amount_original FROM public.all_regulatory_fines_trusted WHERE regulator='BaFin' AND ${address} LIKE '%.html%' AND ${address} NOT LIKE '%\\_en.html%' AND amount_original IS NOT NULL)
 WHEN regulator='BaFin' AND firm_individual LIKE '${PRESS}%' THEN (${page},amount_original) IN
 (SELECT ${page},amount_original FROM public.all_regulatory_fines_trusted WHERE regulator='BaFin' AND firm_individual NOT LIKE '${PRESS}%' AND amount_original IS NOT NULL)
 ELSE false END) IS NOT TRUE`;

/** Older BaFin records keep the headline as the name: "X AG: BaFin threatens ...", "BaFin orders X AG to ...". */
const HEADLINE = "(?:(.{2,}?): BaFin .*|BaFin orders (.{2,}?) to .*|BaFin makes voting rights notification for (.+))";

/** Taiwan often fines a company's responsible person, and the record is filed under the company. */
export const ON_OFFICER_SQL = `(regulator='TWFSC' AND regexp_replace(breach_type,'governing responsible persons|as the (responsible person|person responsible)',' ','gi') ~* '\\y(responsible persons?|persons? responsible|persons?[- ]in[- ]charge|representative)\\y' AND breach_type !~* '(\\yand|,) its ')`;
/** Who a record is about, as a reader should see it. */
export const PARTY_SQL = `CASE WHEN ${ON_OFFICER_SQL} AND firm_individual !~* 'responsible person|person responsible|person in charge|^(associated|employee|former)' THEN 'Responsible person of ' || firm_individual
 WHEN regulator='BaFin' THEN regexp_replace(regexp_replace(firm_individual,'^${PRESS}',''),'^${HEADLINE}$','\\1\\2\\3')
 ELSE firm_individual END`;
