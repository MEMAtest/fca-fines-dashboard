// World Bank, Country and Lending Groups, FY2027 (GNI per capita for 2025).
// https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups
// https://api.worldbank.org/v2/country?format=json&per_page=400 retrieved 27 Dec 2026.
// RegActions: selected only classified economies; grouped World Bank codes by income.
// Evaluation only. Do not infer income from parent states or use it as a risk input.
export const incomeGroups = {
  "LIC": "AFG BDI BFA CAF COD ERI ETH GMB GNB LBR MDG MLI MOZ MWI NER PRK RWA SDN SLE SOM SSD SYR TCD UGA YEM",
  "LMC": "AGO BEN BGD BOL BTN CIV CMR COG COM DJI EGY GHA GIN HND HTI IND KEN KGZ KHM KIR LAO LBN LSO MAR MMR MRT NAM NGA NIC NPL PAK PNG PSE SEN SLB STP SWZ TGO TJK TLS TUN TZA UZB VEN VUT ZMB ZWE",
  "UMC": "ALB ARG ARM AZE BIH BLR BLZ BRA BWA CHN COL CPV CUB DMA DOM DZA ECU FJI FSM GAB GEO GNQ GRD GTM IDN IRN IRQ JAM JOR KAZ LBY LCA LKA MDA MDV MEX MHL MKD MNE MNG MUS MYS PER PHL PRY SLV SRB SUR THA TKM TON TUR TUV UKR VCT VNM WSM XKX ZAF",
  "HIC": "ABW AND ARE ASM ATG AUS AUT BEL BGR BHR BHS BMU BRB BRN CAN CHE CHI CHL CRI CUW CYM CYP CZE DEU DNK ESP EST FIN FRA FRO GBR GIB GRC GRL GUM GUY HKG HRV HUN IMN IRL ISL ISR ITA JPN KNA KOR KWT LIE LTU LUX LVA MAC MAF MCO MLT MNP NCL NLD NOR NRU NZL OMN PAN PLW POL PRI PRT PYF QAT ROU RUS SAU SGP SMR SVK SVN SWE SXM SYC TCA TTO URY USA VGB VIR"
} as const;

export type IncomeGroup = keyof typeof incomeGroups | "unclassified";
const byCode = new Map<string, IncomeGroup>();
for (const [group, codes] of Object.entries(incomeGroups)) {
  for (const code of codes.split(" ")) {
    if (byCode.has(code)) throw new Error("Duplicate income classification: " + code);
    byCode.set(code, group as IncomeGroup);
  }
}
export const incomeForAudit = (iso3: string): IncomeGroup => byCode.get(iso3) ?? "unclassified";
