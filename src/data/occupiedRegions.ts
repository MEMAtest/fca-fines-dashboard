/**
 * Ukraine itself is not under sanctions, but the UK, EU and US ban most trade
 * and investment with the parts Russia occupies. Saying only "no sanctions"
 * would be false comfort. Read from the official texts on 29 December 2026.
 */
export const REGIONAL_LIMITS: Readonly<Record<string, { short: string; clause: string }>> = {
  UA: { short: "Occupied regions only", clause: "the UK, EU and US ban most trade and investment with its occupied regions" },
};

const LAND = "Crimea, Sevastopol and the parts of Donetsk, Kherson, Luhansk and Zaporizhzhia that Ukraine’s government does not control";
export const OCCUPIED_RULES = {
  UK: { where: LAND, provision: "Russia (Sanctions) (EU Exit) Regulations 2019, regulations 18, 30B to 30H and 47 to 54", url: "https://www.legislation.gov.uk/uksi/2019/855" },
  EU: { where: LAND, provision: "Regulations (EU) No 692/2014 and (EU) 2022/263", url: "https://eur-lex.europa.eu/eli/reg/2022/263" },
  US: { where: "Crimea and the so-called Donetsk and Luhansk People’s Republics", provision: "Executive Orders 13685 and 14065, and 31 CFR Part 589", url: "https://www.federalregister.gov/documents/2022/02/23/2022-04020/blocking-property-of-certain-persons-and-prohibiting-certain-transactions-with-respect-to-continued" },
} as const;
