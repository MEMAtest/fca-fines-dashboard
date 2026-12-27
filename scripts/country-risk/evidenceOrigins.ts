// Public, fixed resources only. No user-controlled requests. EOIR is the OECD's
// embedded Global Forum dataset; check the publisher's version pointer too.
export const origins = {
  singapore: "https://data.gov.sg/datasets/d_ca0b908cf06a267ca06acbd5feb4465c/view",
  findex: "https://thedocs.worldbank.org/en/doc/be6615202d1f08a25855c8ac2d615122-0050012025/related/GlobalFindexDatabase2025.csv",
  glossary: "https://thedocs.worldbank.org/en/doc/be6615202d1f08a25855c8ac2d615122-0050012025/related/GlobalFindex2025-glossary.xlsx",
  panamaLicence: "https://www.datosabiertos.gob.pa/api/3/action/package_show?id=pgn-informe-estadistico-de-delitos-de-estafas-y-otros-fraudes-de-enero-a-junio-2026",
  panamaFraud: "https://www.datosabiertos.gob.pa/dataset/e1c36a93-0f51-4373-8e59-941e49a461e2/resource/b559c81b-cbe3-4af2-80ed-c0775bb1987e/download/informe-estadistico-de-delitos-de-estafas-y-otros-fraudes-enero-a-junio-2026-csv.csv",
  vg: "https://www.bvifsc.vg/sites/default/files/virgin_islands_2022_ml_risk_assessmentam.pdf",
  bm: "https://www.gov.bm/files/media-library/20260706/c0025656-2024-money-laundering-and-terrorist-financing-risk-assessment.pdf",
  ky: "https://www.cima.ky/upimages/commonfiles/2021NRA_1661449870.pdf",
  je: "https://www.gov.je/industry/finance/financialcrime/nationalriskassessments/Pages/index.aspx",
  gg: "https://www.gfsc.gg/commission/financial-crime/national-risk-assessment",
  bs: "https://scb.gov.bs/wp-content/uploads/2026/10/PUBLIC-Corporate-Services-Sector-Risk-Assessment-Report-f-v2.pdf",
  estat: "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/crim_off_cat?lang=en&unit=NR&sinceTimePeriod=2022",
  nz: "https://www.police.govt.nz/advice-services/businesses-and-organisations/nz-financial-intelligence-unit-fiu/fiu-reports",
  canada: "https://www.canada.ca/en/department-finance/programs/financial-sector-policy/nira-neri/2025.html",
  australia:
    "https://www.austrac.gov.au/sites/default/files/2024-07/2024%20AUSTRAC%20Money%20Laundering%20NRA.pdf",
  toc: "https://treaties.un.org/Pages/ViewDetails.aspx?src=TREATY&mtdsg_no=XVIII-12&chapter=18&clang=_en",
  protocol:
    "https://treaties.un.org/Pages/ViewDetails.aspx?src=TREATY&mtdsg_no=XVIII-12-a&chapter=18&clang=_en",
  gangs:
    "https://data.unodc.org/datareport/hom-victim?submitted=1&indicator%5B0%5D=Victims%20of%20intentional%20homicide&dimension%5B0%5D=by%20situational%20context&age%5B0%5D=Total&unitofmeasurement%5B0%5D=Counts&year_start=2015&year_end=2024&limit=25&download=csv",
  victims:
    "https://data.unodc.org/datareport/tip-victims?submitted=1&dimension%5B0%5D=Total&category%5B0%5D=Total&age%5B0%5D=Total&sex%5B0%5D=Total&year_start=2014&year_end=2023&limit=25&download=csv",
  eu: "https://finance.ec.europa.eu/financial-crime/anti-money-laundering-and-countering-financing-terrorism-international-level_en",
  notice:
    "https://finance.ec.europa.eu/news/commission-updates-list-high-risk-third-countries-support-international-fight-against-financial-2026-12-07_en",
  fin: "https://www.fincen.gov/resources/statutes-and-regulations/special-measures/",
  ca: "https://www.international.gc.ca/world-monde/international_relations-relations_internationales/sanctions/current-actuelles.aspx?lang=eng",
  au: "https://www.dfat.gov.au/international-relations/security/sanctions/sanctions-regimes-currently-implemented-under-australian-sanction-law",
  ch: "https://www.seco.admin.ch/de/sanktionsverordnungen",
  jp: "https://www.mof.go.jp/policy/international_policy/gaitame_kawase/gaitame/economic_sanctions/list.html",
  pa: "https://cnbc.mef.gob.pa/evaluaciones-de-riesgo-y-otros/",
  uk: "https://www.gov.uk/government/publications/national-risk-assessment-of-money-laundering-and-terrorist-financing-2025",
  us: "https://home.treasury.gov/news/press-releases/jy2080",
  csv: "https://datawrapper.dwcdn.net/LGXCI/76/dataset.csv",
  oecdm: "https://datawrapper.dwcdn.net/LGXCI/76/",
  oecdData: "https://datawrapper.dwcdn.net/LGXCI/",
  traffic: "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=VC_HTF_DETV&pageSize=20000",
  ic3: "https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf",
  wci: "https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0297312.s001&type=supplementary",
} as const;
export type Origin = keyof typeof origins;
