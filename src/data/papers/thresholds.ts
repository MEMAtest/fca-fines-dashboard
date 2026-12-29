/**
 * The limits in "AML limits by country". Each was read at the official source on 29 December 2026, except those
 * marked `fromRules`, which come from our rules database because the official page would not open. NO React imports here.
 */
export type LimitKey = "check" | "owner" | "suspicious" | "records";
export const LIMIT_ROWS: Record<LimitKey, string> = {
  check: "One-off payment that triggers a check", owner: "Who counts as a beneficial owner", suspicious: "Time to report a suspicion", records: "How long to keep records",
};

interface Limit {
  iso2: string; name: string;
  /** The general one-off limit, where the law sets one. */
  check?: { amount: number; currency: string; text: string };
  facts: Record<LimitKey, string>;
  fromRules?: LimitKey[];
  sources: Array<{ label: string; href: string }>;
}

/** Euro rates from the European Central Bank. The dirham and Cayman dollar are fixed to the US dollar. */
export const RATE_DATE = "28 December 2026";
const PER_EURO: Record<string, number> = { EUR: 1, USD: 1.0677, JPY: 173.58, GBP: 0.83538, CAD: 1.5321, SGD: 1.3892, ZAR: 19.0743, AED: 1.0677 * 3.6725, KYD: 1.0677 / 1.2 };
export const inPounds = (amount: number, currency: string) => (amount / PER_EURO[currency]) * PER_EURO.GBP;

export const LIMITS: Limit[] = [
  { iso2: "BR", name: "Brazil",
    facts: { check: "We did not confirm a general limit", owner: "Set by each firm, but never above 25%", suspicious: "Up to 45 days to analyse, then the next working day", records: "At least 10 years" },
    sources: [{ label: "Central Bank Circular 3,978", href: "https://normativos.bcb.gov.br/Lists/Normativos/Attachments/50905/Circ_3978_v6_L.pdf" }] },
  { iso2: "CA", name: "Canada", check: { amount: 10000, currency: "CAD", text: "C$10,000, cash" },
    facts: { check: "C$10,000 or more in cash. C$1,000 or more for an international transfer", owner: "25% or more", suspicious: "As soon as practicable", records: "At least 5 years" },
    sources: [{ label: "FINTRAC identity checks", href: "https://fintrac-canafe.canada.ca/guidance-directives/client-clientele/client/fin-eng" }, { label: "beneficial owners", href: "https://fintrac-canafe.canada.ca/guidance-directives/client-clientele/bor-eng" }, { label: "suspicious transactions", href: "https://fintrac-canafe.canada.ca/guidance-directives/transaction-operation/str-dod/str-dod-eng" }, { label: "records", href: "https://fintrac-canafe.canada.ca/guidance-directives/recordkeeping-document/record/fin-eng" }] },
  { iso2: "KY", name: "Cayman Islands", check: { amount: 10000, currency: "KYD", text: "CI$10,000" },
    facts: { check: "More than CI$10,000. Any amount for a one-off wire transfer", owner: "10% or more", suspicious: "Promptly", records: "At least 5 years" }, fromRules: ["suspicious"],
    sources: [{ label: "Anti-Money Laundering Regulations, 2025 Revision", href: "https://www.cima.ky/upimages/lawsregulations/Anti-MoneyLaunderingRegulations2025Revision,LG6,S1_1738770781.pdf" }] },
  { iso2: "DE", name: "Germany", check: { amount: 15000, currency: "EUR", text: "€15,000" },
    facts: { check: "€15,000 or more. €1,000 or more for a money transfer", owner: "More than 25%", suspicious: "Without delay", records: "5 years, and destroyed after 10 at the latest" },
    sources: [{ label: "Money Laundering Act, section 10", href: "https://www.gesetze-im-internet.de/gwg_2017/__10.html" }, { label: "section 3", href: "https://www.gesetze-im-internet.de/gwg_2017/__3.html" }, { label: "section 8", href: "https://www.gesetze-im-internet.de/gwg_2017/__8.html" }, { label: "section 43", href: "https://www.gesetze-im-internet.de/gwg_2017/__43.html" }] },
  { iso2: "JP", name: "Japan", check: { amount: 2000000, currency: "JPY", text: "¥2 million, cash" },
    facts: { check: "More than ¥2 million in cash. More than ¥100,000 for a cash transfer", owner: "More than 25%", suspicious: "Promptly", records: "7 years" }, fromRules: ["owner"],
    sources: [{ label: "National Police Agency annual report, 2024", href: "https://www.npa.go.jp/sosikihanzai/jafic/en/nenzihokoku_e/data/jafic_e2024.pdf" }] },
  { iso2: "NG", name: "Nigeria", check: { amount: 1000, currency: "USD", text: "US$1,000" },
    facts: { check: "More than US$1,000, including transfers", owner: "5% or more, in Central Bank guidance. The Act sets no percentage", suspicious: "A written report within 24 hours", records: "At least 5 years" },
    sources: [{ label: "Money Laundering (Prevention and Prohibition) Act 2022, on the financial intelligence unit's site", href: "https://www.nfiu.gov.ng/LawsAndRegulations" }, { label: "Central Bank guidance on beneficial owners", href: "https://www.cbn.gov.ng/Out/2023/FPRD/Circular%20on%20Guidance%20Ultimate%20Beneficial%20Ownership%20of%20Legal%20Persons%20and%20Legal%20Arrangements.pdf" }] },
  { iso2: "SG", name: "Singapore", check: { amount: 20000, currency: "SGD", text: "S$20,000" },
    facts: { check: "More than S$20,000, at a bank", owner: "More than 25%", suspicious: "Promptly", records: "At least 5 years" },
    sources: [{ label: "MAS Notice 626", href: "https://www.mas.gov.sg/-/media/amld-amendments---30-june-2025/mas-notice-626.pdf" }, { label: "MAS guidelines on beneficial owners", href: "https://www.mas.gov.sg/-/media/amld-amendments---30-june-2025/guidelines-to-mas-notice-psn02.pdf" }] },
  { iso2: "ZA", name: "South Africa", check: { amount: 5000, currency: "ZAR", text: "R5,000" },
    facts: { check: "R5,000 or more", owner: "5% or more, in official guidance", suspicious: "15 working days at most", records: "At least 5 years" }, fromRules: ["records"],
    sources: [{ label: "Control Regulations", href: "https://www.fic.gov.za/wp-content/uploads/2023/10/Money-Laundering-and-Terrorist-Financing-Control-Regulations.pdf" }, { label: "guidance on beneficial owners", href: "https://www.fic.gov.za/wp-content/uploads/2024/08/PCC-59-Beneficial-ownership.pdf" }] },
  { iso2: "AE", name: "United Arab Emirates", check: { amount: 55000, currency: "AED", text: "AED 55,000" },
    facts: { check: "AED 55,000 or more. AED 3,500 or more for a wire transfer", owner: "25% or more", suspicious: "Immediately", records: "At least 5 years" },
    sources: [{ label: "Cabinet Resolution 134 of 2025", href: "https://www.moet.gov.ae/documents/20121/4540669/Cabinet+Resolution+No.+(134)+of+2025+Regarding+the+Executive+Regulations+of+Federal+Decree+by+Law+No.+(10)+of+2025+Regarding+Anti-Money+Laundering,+and+Combating+the+Financing+of+Terrorism+and+Proliferation+Finan.pdf/7c256304-3fb2-4e04-7618-1dfc5602cd50?t=1792565629285" }] },
  { iso2: "GB", name: "United Kingdom", check: { amount: 12000, currency: "GBP", text: "£12,000" },
    facts: { check: "£12,000 or more. More than £800 for a money transfer", owner: "More than 25%", suspicious: "As soon as practicable", records: "5 years" }, fromRules: ["suspicious"],
    sources: [{ label: "Money Laundering Regulations 2017, regulation 27", href: "https://www.legislation.gov.uk/uksi/2017/692/regulation/27" }, { label: "regulation 5", href: "https://www.legislation.gov.uk/uksi/2017/692/regulation/5" }, { label: "regulation 40", href: "https://www.legislation.gov.uk/uksi/2017/692/regulation/40" }, { label: "Proceeds of Crime Act 2002, section 330", href: "https://www.legislation.gov.uk/ukpga/2002/29/section/330" }] },
  { iso2: "US", name: "United States",
    facts: { check: "We did not confirm a general limit. Transfer records start at $3,000", owner: "25% or more, plus one person in control", suspicious: "30 days for a bank, 60 if no suspect is known", records: "5 years" },
    sources: ["1010.230", "1010.410", "1010.430", "1020.320"].map((section) => ({ label: `31 CFR ${section}`, href: `https://www.ecfr.gov/current/title-31/section-${section}` })) },
];

export const EU_CHANGES = [
  { rule: "One-off transaction", now: "€15,000 or more", next: "€10,000 or more" },
  { rule: "One-off cash transaction", now: "No separate limit for most firms", next: "Identify the customer from €3,000" },
  { rule: "One-off money transfer", now: "More than €1,000", next: "€1,000 or more" },
  { rule: "Beneficial owner", now: "More than 25%", next: "25% or more" },
  { rule: "Cash payments to a business", now: "Set by each country", next: "€10,000 at most, or lower if a country chooses" },
  { rule: "Keeping records", now: "5 years, and a country can add up to 5 more", next: "5 years. An authority can require up to 5 more, case by case" },
];

export const DATES_2027 = [
  { iso: "2027-01-18", day: "18 January", place: "United States", what: "The GENIUS Act on stablecoins takes effect by this date. Issuers will have to run anti-money laundering programmes.", href: "https://www.congress.gov/119/plaws/publ27/PLAW-119publ27.htm" },
  { iso: "2027-07-10", day: "10 July", place: "European Union", what: "One set of anti-money laundering rules applies directly in every member state.", href: "https://eur-lex.europa.eu/eli/reg/2024/1624/oj" },
  { iso: "2027-07-10", day: "10 July", place: "Austria", what: "A new law on the register of company owners replaces the current one.", href: "https://ogd.ris.bka.gv.at/Dokumente/BgblAuth/BGBLA_2026_I_94/BGBLA_2026_I_94.pdf" },
  { iso: "2027-10-25", day: "25 October", place: "United Kingdom", what: "The new rules for crypto firms start in full.", href: "https://www.legislation.gov.uk/uksi/2026/102/contents/made" },
];

/** Median share of rules at each stage, across the 60 countries with at least 50 rules sorted by stage (21 December 2026). */
export const STAGE_SHARES = [
  { label: "Taking on a customer", share: 26 }, { label: "Ongoing checks", share: 43 }, { label: "Investigating and reporting", share: 8 }, { label: "Ending the relationship", share: 3 }, { label: "Every stage", share: 14 },
];
