type Link = {
  name: string;
  aliases?: string[];
  basis: string;
  date: string;
  url: string;
};
type Family = {
  parent: string;
  brand: string;
  aliases: string[];
  links: Link[];
};
const dbsi =
  "https://country.db.com/usa/documents/financial-information/DBSI-Audited-Statement-of-Financial-Condition-Dec-2025-Final.pdf#page=6";
const fed =
  "https://www.federalreserve.gov/newsevents/pressreleases/files/enf20230719a1.pdf";
const hsbc =
  "https://www.hsbc.com/-/files/hsbc/investors/hsbc-results/2025/annual/pdfs/hsbc-holdings-plc/260225-annual-report-and-accounts-2025.pdf?download=1#page=325";
const barclays =
  "https://home.barclays/content/dam/home-barclays/documents/investor-relations/ResultAnnouncements/FullYear2025Results/FY25-BPLC-Pillar-3.pdf#page=12";
const date = "31 Dec 2025";
export const families: Family[] = [
  {
    parent: "Deutsche Bank AG",
    brand: "Deutsche Bank",
    aliases: [
      "Deutsche Bank Aktiengesellschaft",
      "Deutsche Bank AG, Frankfurt am Main, Germany",
      "Deutsche Bank Aktiengesellschaft (ARBN 064 165 162)",
    ],
    links: [
      {
        name: "Deutsche Bank Securities Inc.",
        aliases: [
          "Deutsche Bank Securities, Inc.",
          "Deutsche Bank Securities; Inc.",
          "Deutsche Bank Securities Inc",
          'Deutsche Bank Securities Inc.; ("DBSI")',
        ],
        basis:
          "Indirect wholly owned subsidiary via DB USA Corporation · audited accounts, note 1",
        date,
        url: dbsi,
      },
      {
        name: "DB USA Corporation",
        aliases: ["DB USA Corporation, New York, New York"],
        basis: "Direct wholly owned subsidiary · audited accounts, note 1",
        date,
        url: dbsi,
      },
      {
        name: "Deutsche Bank Trust Company Americas",
        aliases: [
          "Deutsche Bank Trust Company Americas, New York, New York",
          "Deutsche Bank Trust Company Americas, New York, NY",
        ],
        basis:
          "Controlled by DB USA Corporation · Federal Reserve consent order",
        date: "19 Jul 2023",
        url: fed,
      },
      {
        name: "Deutsche Bank AG New York Branch",
        basis:
          "Branch, not a separate subsidiary · Federal Reserve consent order",
        date: "19 Jul 2023",
        url: fed,
      },
    ],
  },
  {
    parent: "HSBC Holdings plc",
    brand: "HSBC",
    aliases: [],
    links: [
      "HSBC Bank plc",
      "HSBC UK Bank plc",
      "HSBC Continental Europe",
      "HSBC Bank (China) Company Limited",
      "HSBC Bank Malaysia Berhad",
      "The Hongkong and Shanghai Banking Corporation Limited",
    ].map((name) => ({
      name,
      basis: "Subsidiary · HSBC annual report, note 19",
      date,
      url: hsbc,
    })),
  },
  {
    parent: "Barclays PLC",
    brand: "Barclays",
    aliases: [],
    links: [
      "Barclays Bank PLC",
      "Barclays Bank UK PLC",
      "Barclays Bank Ireland PLC",
      "Barclays Capital Securities Limited",
    ].map((name) => ({
      name,
      basis: "Subsidiary · Barclays Pillar 3, scope of consolidation",
      date,
      url: barclays,
    })),
  },
];
const key = (s: string) => s.trim().toLowerCase();
export function relationship(firm: string) {
  for (const family of families) {
    const root = [family.parent, ...family.aliases];
    const members = family.links.map((l) => [l.name, ...(l.aliases ?? [])]);
    const names =
      [root, ...members].find((set) =>
        set.some((name) => key(name) === key(firm)),
      ) ?? (key(firm) === key(family.brand) ? root : null);
    if (names)
      return {
        family,
        company: names.map(key),
        all: [root, ...members].flat().map(key),
        name: names[0],
      };
  }
}
export const recognisedNames = families
  .flatMap((f) => [
    f.parent,
    f.brand,
    ...f.aliases,
    ...f.links.map((l) => l.name),
  ])
  .sort((a, b) => b.length - a.length);
