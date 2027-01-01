import { plainText } from "../utils/plainText.js";
// FAQ data for SEO — consumed by React components and prerender script.
// NO React/JSX imports here. Each answer is 40-60 words for Google PAA extraction.
import { REGULATOR_COUNT } from "../constants/site.js";

export interface FAQItem {
  question: string
  answer: string
  category:
    | 'Global Enforcement'
    | 'Platform & Data'
    | 'EU Regulators'
    | 'APAC Regulators'
    | 'Americas Regulators'
    | 'Regulator Profiles'
    | 'Biggest Fines'
    | 'How FCA Works'
    | 'By Year'
    | 'By Sector'
    | 'Specific Cases'
    | 'Financial Crime'
    | 'General'
  slug: string
  relatedArticle?: string // slug of related blog post
}

export const faqItems: FAQItem[] = [
  // ── Global Enforcement ─────────────────────────────────────────────────────
  {
    question: 'Which financial regulator issues the largest fines globally?',
    answer: 'US authorities have imposed some of the largest penalties. FinCEN imposed US$3.4 billion on Binance in 2023 and US$1.3 billion on TD Bank in 2024, and the SEC and CFTC have also passed US$1 billion in single cases. In Europe the FCA has issued fines of hundreds of millions of pounds. ASIC in Australia and MAS in Singapore also publish enforcement actions.',
    category: 'Global Enforcement',
    slug: 'largest-fines-globally',
  },
  {
    question: 'What is AML enforcement and which regulators lead globally?',
    answer: 'Anti-money laundering (AML) enforcement penalises firms for failing to detect and prevent money laundering. AML enforcers include the FCA, BaFin (Germany), FinCEN (US), AUSTRAC (Australia) and MAS (Singapore). Some AML penalties run to hundreds of millions of pounds, such as the £264.8 million court fine on NatWest in 2021.',
    category: 'Global Enforcement',
    slug: 'aml-enforcement-global',
  },
  {
    question: 'Which countries have the strictest financial regulators?',
    answer: 'There is no official ranking of financial regulators by strictness. Compare them on their powers, their maximum penalties and their published enforcement records. The UK FCA, for example, can impose unlimited fines for market abuse.',
    category: 'Global Enforcement',
    slug: 'strictest-financial-regulators',
  },
  {
    question: 'What trends are emerging in global financial enforcement?',
    answer: 'Themes to watch include financial crime controls and personal accountability. In the UK, the three largest FCA fines of 2025 concerned financial crime controls, while in 2026 the FCA consulted on simplifying the Senior Managers and Certification Regime.',
    category: 'Global Enforcement',
    slug: 'global-enforcement-trends',
  },

  // ── Platform & Data ────────────────────────────────────────────────────────
  {
    question: 'How many regulators does RegActions track?',
    answer: `RegActions tracks enforcement actions from ${REGULATOR_COUNT} configured live financial regulators across Europe, the Americas, Asia-Pacific, the Middle East, Africa, and offshore financial centres. Coverage includes major regulators like the FCA, BaFin, SEC, AMF, ASIC, MAS, FINMA, FSCA, CBN, and NGSEC, providing a global view of regulatory enforcement.`,
    category: 'Platform & Data',
    slug: 'how-many-regulators',
  },
  {
    question: 'How does RegActions collect enforcement data?',
    answer: 'RegActions monitors official regulator publications for new enforcement actions, final notices, and penalty decisions. Records are normalised into a common format, checked before publication, and linked back to the original regulator source wherever available.',
    category: 'Platform & Data',
    slug: 'how-data-collected',
  },
  {
    question: 'How often is RegActions enforcement data updated?',
    answer: 'RegActions reviews official regulator publications regularly and refreshes historical records when regulators publish corrections or amendments. Update timing can vary by regulator and source format, so each action should be checked against its linked official evidence when timing is critical.',
    category: 'Platform & Data',
    slug: 'data-update-frequency',
  },
  {
    question: 'Can I compare fines across different regulators?',
    answer: `Yes, RegActions provides cross-regulator comparison tools. You can search and filter enforcement actions across all ${REGULATOR_COUNT} configured live regulators simultaneously, compare penalty amounts, breach categories, and enforcement trends. The unified dashboard normalises data from different jurisdictions so you can benchmark enforcement activity across regions.`,
    category: 'Platform & Data',
    slug: 'compare-across-regulators',
  },
  {
    question: 'What types of regulatory fines does RegActions track?',
    answer: 'RegActions tracks all types of financial regulatory enforcement including monetary penalties, censures, suspensions, and bans. Fines are categorised by breach type such as AML failures, market abuse, consumer protection, conduct, prudential, and governance failings. Each action includes the penalty amount, date, firm, and breach details.',
    category: 'Platform & Data',
    slug: 'types-of-fines-tracked',
  },

  // ── EU Regulators ──────────────────────────────────────────────────────────
  {
    question: 'What is BaFin and what does it regulate?',
    answer: 'BaFin (Bundesanstalt fur Finanzdienstleistungsaufsicht) is Germany\'s federal financial supervisory authority. It regulates banks, insurance companies, and securities trading in Germany. BaFin has issued significant fines for AML failures, market manipulation, and governance breaches, with enforcement activity increasing notably since 2020.',
    category: 'EU Regulators',
    slug: 'what-is-bafin',
  },
  {
    question: 'What is ESMA\'s role in EU financial regulation?',
    answer: 'ESMA (European Securities and Markets Authority) is an EU-wide body that coordinates securities regulation across member states. It sets common standards, directly supervises credit rating agencies and trade repositories, and can restrict harmful financial products. ESMA works alongside national regulators like BaFin, AMF, and CNMV.',
    category: 'EU Regulators',
    slug: 'esma-role-eu-regulation',
  },
  {
    question: 'How do EU regulators coordinate enforcement?',
    answer: 'EU regulators coordinate through ESMA, the EBA (banking), and EIOPA (insurance). They share intelligence, conduct joint investigations, and apply harmonised rules under MiFID II, MAR, and AMLD. National regulators like BaFin, AMF, and CONSOB retain primary enforcement powers but cooperate on cross-border cases through formal agreements.',
    category: 'EU Regulators',
    slug: 'eu-enforcement-coordination',
  },

  // ── APAC Regulators ────────────────────────────────────────────────────────
  {
    question: 'Which APAC regulators are most active in enforcement?',
    answer: 'The answer depends on whether you count notices, money or people sanctioned, and regulators do not report on the same basis. For Asia-Pacific, compare ASIC (Australia), MAS (Singapore), the HKMA and SFC (Hong Kong) and SEBI (India), and read the underlying notices before drawing conclusions.',
    category: 'APAC Regulators',
    slug: 'apac-active-regulators',
  },
  {
    question: 'How does ASIC enforce financial regulation in Australia?',
    answer: 'ASIC (Australian Securities and Investments Commission) regulates financial services, markets, and consumer credit in Australia. It can issue infringement notices, seek civil penalties in court, remove or restrict people from providing financial or credit services, and pursue criminal matters. Its 2027 priorities include misconduct by banks, insurers and superannuation trustees that compounds cost of living pressures.',
    category: 'APAC Regulators',
    slug: 'asic-enforcement-australia',
  },

  // ── Americas Regulators ────────────────────────────────────────────────────
  {
    question: 'How does the SEC\'s enforcement approach differ from the FCA?',
    answer: 'The SEC (US) brings civil cases only and refers criminal matters to the Department of Justice. Its largest penalties have passed US$1 billion. The FCA (UK) can bring civil, regulatory and criminal cases itself, and gives a 30% discount to firms that settle early. SEC cases more often go through the courts, while most FCA cases settle.',
    category: 'Americas Regulators',
    slug: 'sec-vs-fca-enforcement',
  },
  {
    question: 'What does FINRA do and how does it issue fines?',
    answer: 'FINRA (Financial Industry Regulatory Authority) is a self-regulatory organisation overseeing US broker-dealers. It conducts examinations, investigates misconduct, and issues fines for violations of securities rules. FINRA fines range from thousands to tens of millions of dollars, targeting issues like unsuitable recommendations, AML failures, and supervisory breakdowns.',
    category: 'Americas Regulators',
    slug: 'what-is-finra',
  },

  // ── Biggest Fines ──────────────────────────────────────────────────────────
  {
    question: 'What is the biggest FCA fine ever issued?',
    answer: 'The largest FCA fine is £284,432,000, imposed on Barclays Bank in May 2015 for failing to control business practices in its foreign exchange business. The second largest is the £264,772,620 penalty on National Westminster Bank in December 2021, set by a court after the bank was convicted of money laundering offences.',
    category: 'Biggest Fines',
    slug: 'biggest-fca-fine-ever',
    relatedArticle: '20-biggest-fca-fines-of-all-time',
  },
  {
    question: 'Which banks have been fined the most by the FCA?',
    answer: 'NatWest Group, including RBS, has the highest total at about £631 million, which includes a £264.8 million court fine in 2021. Barclays follows at about £530 million, then Lloyds Banking Group at £455 million, Deutsche Bank at £395 million and JPMorgan at £360 million. Large banks account for about three quarters of all FCA fines by value.',
    category: 'Biggest Fines',
    slug: 'banks-fined-most-by-fca',
    relatedArticle: 'fca-fines-banks-complete-list',
  },

  // ── How FCA Works ──────────────────────────────────────────────────────────
  {
    question: 'How does the FCA calculate fines?',
    answer: 'The FCA calculates fines using a five-step framework set out in its Decision Procedure and Penalties Manual (DEPP). It considers the seriousness of the breach, the firm\'s revenue from the relevant activity, any aggravating or mitigating factors, deterrence, and whether the firm agreed to settle early for a 30% discount.',
    category: 'How FCA Works',
    slug: 'how-fca-calculates-fines',
    relatedArticle: 'fca-fines-database-how-to-search',
  },
  {
    question: 'What happens when the FCA fines a company?',
    answer: 'The FCA publishes a Final Notice on its website setting out what went wrong and the penalty. The firm must pay by a set date. The fine is public, so it can affect the firm\'s reputation, share price and client relationships. The FCA keeps enough of the money to cover its enforcement costs and passes the rest to HM Treasury.',
    category: 'How FCA Works',
    slug: 'what-happens-when-fca-fines-company',
    relatedArticle: 'fca-final-notices-explained',
  },
  {
    question: 'Can the FCA fine individuals?',
    answer: 'Yes. Individual fines range from a few hundred pounds, usually set by a court, to £76 million, the amount imposed on Stewart Ford in 2019 over Keydata. Most are far smaller, and half of those since 2016 are £100,000 or less. Under the Senior Managers and Certification Regime, senior managers can be held personally accountable, and the FCA can also ban people from financial services.',
    category: 'How FCA Works',
    slug: 'can-fca-fine-individuals',
    relatedArticle: 'fca-fines-individuals-personal-accountability',
  },
  {
    question: 'What is a Final Notice from the FCA?',
    answer: 'A Final Notice is the formal document the FCA publishes when it has concluded enforcement action against a firm or individual. It sets out the rule breaches, the investigation findings, the penalty amount, and any conditions imposed. Final Notices are published on the FCA website and serve as public enforcement records.',
    category: 'How FCA Works',
    slug: 'what-is-fca-final-notice',
    relatedArticle: 'fca-final-notices-explained',
  },
  {
    question: 'What is the SM&CR and how does it affect fines?',
    answer: 'The Senior Managers and Certification Regime (SM&CR) holds senior managers personally accountable for their areas of responsibility. Since its introduction, the FCA can fine individuals who fail to take reasonable steps to prevent regulatory breaches in their business areas, increasing personal liability for compliance failures.',
    category: 'How FCA Works',
    slug: 'smcr-and-fca-fines',
    relatedArticle: 'senior-managers-regime-fca-fines',
  },

  // ── By Year ────────────────────────────────────────────────────────────────
  {
    question: 'What is the FCA biggest fine in 2025?',
    answer: 'The biggest FCA fine in 2025 was £44,078,500, imposed on Nationwide Building Society in December for inadequate financial crime controls. Barclays Bank was fined £39,314,700 and Monzo Bank £21,091,300 in July, also over financial crime controls. The London Metal Exchange was fined £9,245,900 in March.',
    category: 'By Year',
    slug: 'biggest-fca-fine-2025',
    relatedArticle: 'fca-fines-2025-complete-list',
  },
  {
    question: 'How many FCA fines were issued in 2025?',
    answer: 'The FCA record shows 21 financial penalties in 2025, worth £124.2 million in total. Three fines, on Nationwide, Barclays and Monzo, made up £104.5 million of that. More than half of the penalties were on individuals, mostly for market abuse, pension transfer advice and integrity failings.',
    category: 'By Year',
    slug: 'how-many-fca-fines-2025',
    relatedArticle: 'fca-fines-2025-complete-list',
  },
  {
    question: 'What are the biggest FCA fines in 2026?',
    answer: 'The biggest FCA fine in 2026 was £12,993,700, on John Wood Group in March. The next largest were on individuals: Darren Reynolds (£2,037,892, January) and Crispin Odey (£1,529,374, September). Equifax was fined £781,000 on 17 December, taking the year\'s total to £20,613,006 across 20 fines.',
    category: 'By Year',
    slug: 'biggest-fca-fines-2026',
    relatedArticle: 'fca-fines-december-2026',
  },

  {
    question: 'How many fines did the FCA impose in December 2026?',
    answer: 'One. The FCA fined Equifax Limited £781,000 on 17 December 2026. It also cancelled the permission of 10 firms that month, and eight of those were over unpaid fees alone. The year ended on 20 fines worth £20,613,006.',
    category: 'By Year',
    slug: 'fca-fines-december-2026-count',
    relatedArticle: 'fca-fines-december-2026',
  },

  {
    question: 'What were the biggest regulatory fines in December 2026?',
    answer: 'South Korea fined KB Kookmin Bank 173.6 billion won (about £99 million), the largest of seven banks fined over products linked to a Hong Kong index. An Australian court ordered Entain to pay A$185 million (about £94 million). South Africa fined Steinhoff\'s former finance chief R290.6 million. The FCA\'s only fine was £781,000, on Equifax.',
    category: 'By Year',
    slug: 'biggest-regulatory-fines-december-2026',
    relatedArticle: 'regulatory-roundup-december-2026',
  },

  // ── Specific Cases ─────────────────────────────────────────────────────────
  {
    question: 'Why was Equifax fined by the FCA in 2026?',
    answer: 'The FCA fined Equifax £781,000 in December 2026 for failing to act with due skill, care and diligence. It gave an unregulated overseas firm direct access to UK credit records by mistake, and did not check first with the authorised firm it thought was its customer. The overseas firm ran 61,386 searches in 11 weeks. The fine would have been £1,115,740 without the discount for settling early.',
    category: 'Specific Cases',
    slug: 'why-equifax-fined-2026',
    relatedArticle: 'fca-fines-december-2026',
  },
  {
    question: 'Why was Entain fined A$185 million?',
    answer: 'The Federal Court of Australia ordered Entain Group to pay A$185 million on 10 December 2026, in a case brought by AUSTRAC. Entain admitted that its anti-money laundering programme fell short from December 2018 to December 2024. Press reports say 17 high-risk customers were not properly monitored.',
    category: 'Specific Cases',
    slug: 'why-entain-fined-2026',
    relatedArticle: 'regulatory-roundup-december-2026',
  },
  {
    question: 'Why was Nationwide fined 44 million pounds?',
    answer: 'The FCA fined Nationwide Building Society £44,078,500 in December 2025 for inadequate financial crime systems and controls between October 2016 and July 2021. The fine would have been £62,969,297, but Nationwide settled early and received a 30% discount. The FCA said the society knew about weaknesses in its controls and did not fix them quickly enough.',
    category: 'Specific Cases',
    slug: 'why-nationwide-fined',
  },
  {
    question: 'Why was Barclays fined by the FCA?',
    answer: 'Barclays has been fined several times, for about £530 million in total. The largest was £284.4 million in May 2015 for foreign exchange failings. Others include £72.1 million in 2015 and £42.4 million in 2025 over financial crime risks, £40 million in 2024 for not disclosing arrangements with Qatari investors, and £37.7 million in 2014 over client assets.',
    category: 'Specific Cases',
    slug: 'why-barclays-fined-by-fca',
    relatedArticle: '20-biggest-fca-fines-of-all-time',
  },

  // ── Financial Crime ────────────────────────────────────────────────────────
  {
    question: 'What are the 7 types of financial crime?',
    answer: 'There is no single official list of seven. Those often named are money laundering, terrorist financing, fraud, bribery and corruption, market abuse and insider dealing, sanctions evasion, and tax evasion facilitation. The FCA enforces market abuse rules and the controls firms must have against financial crime. Other bodies, including the National Crime Agency, Serious Fraud Office, HMRC and OFSI, lead on the rest.',
    category: 'Financial Crime',
    slug: 'seven-types-financial-crime',
  },
  {
    question: 'What is the FCA penalty for money laundering?',
    answer: 'FCA penalties for money laundering control failings range from £17,900 for one individual to £163,076,224 for Deutsche Bank in 2017, the largest regulatory fine. NatWest was fined £264.8 million by a court in 2021 after a criminal conviction. The amount depends on the seriousness and length of the failings, the firm\'s revenue, its cooperation and early settlement.',
    category: 'Financial Crime',
    slug: 'fca-penalty-money-laundering',
    relatedArticle: 'fca-aml-fines-anti-money-laundering',
  },

  // ── General ────────────────────────────────────────────────────────────────
  {
    question: 'How much has the FCA fined in total since 2013?',
    answer: 'The FCA took over from the FSA in April 2013. Penalties since then total about £4.8 billion across hundreds of enforcement actions, or about £4.9 billion counting from January 2013. Fine values vary significantly year to year, with 2014 and 2015 seeing the highest totals due to foreign exchange and LIBOR manipulation cases involving major global banks.',
    category: 'General',
    slug: 'total-fca-fines-since-2013',
    relatedArticle: 'fca-enforcement-trends-2013-2025',
  },

  // ── Regulator Profiles ───────────────────────────────────────────────────
  {
    question: 'How does the SEC enforce securities law in the United States?',
    answer: 'The SEC enforces US securities law through civil and administrative proceedings, with penalties regularly exceeding $100 million for major cases. It pursues insider trading, fraud, market manipulation, and registration violations, with more than 1,800 enforcement actions tracked here. The SEC can also refer criminal matters to the Department of Justice for prosecution.',
    category: 'Regulator Profiles',
    slug: 'sec-enforcement-overview',
    relatedArticle: 'sec-fines-enforcement-guide',
  },
  {
    question: 'What is the OCC and why does it have thousands of enforcement actions?',
    answer: 'The OCC (Office of the Comptroller of the Currency) supervises US national banks and federal savings associations. Our record holds more than 5,700 OCC orders dating back to 1987. Most are against individuals or are non-monetary. The largest single OCC penalty in the record is US$750 million, on Bank of America in October 2026.',
    category: 'Regulator Profiles',
    slug: 'occ-enforcement-overview',
    relatedArticle: 'occ-fines-enforcement-guide',
  },
  {
    question: 'How does the Central Bank of Ireland enforce financial regulation?',
    answer: 'The Central Bank of Ireland (CBI) uses an Administrative Sanctions Procedure to impose fines for regulatory breaches across banking, insurance, and investment sectors. Post-Brexit, the CBI has gained strategic importance as firms relocate EU operations to Dublin. With more than 120 tracked enforcement actions, the CBI increasingly focuses on AML, conduct, and governance failures.',
    category: 'Regulator Profiles',
    slug: 'cbi-enforcement-overview',
    relatedArticle: 'cbi-fines-enforcement-guide',
  },
  {
    question: 'What enforcement powers does the AMF have in France?',
    answer: 'The AMF (Autorité des marchés financiers) regulates French financial markets and enforces through its Sanctions Commission. With more than 130 tracked enforcement actions, the AMF pursues market abuse, insider trading, and disclosure failures. The AMF can impose fines up to €100 million or ten times the profit made, and publishes decisions that serve as influential EU precedents.',
    category: 'Regulator Profiles',
    slug: 'amf-enforcement-overview',
  },
  {
    question: 'How does CNMV regulate and enforce in Spain?',
    answer: 'CNMV (Comisión Nacional del Mercado de Valores) supervises Spanish securities markets and investment services. With more than 100 tracked enforcement actions, the CNMV focuses on market abuse, MiFID II compliance, and investor protection. Spain\'s financial penalty framework was significantly reformed in 2015, aligning CNMV\'s enforcement powers more closely with EU standards.',
    category: 'Regulator Profiles',
    slug: 'cnmv-enforcement-overview',
  },
  {
    question: 'How does FINMA enforce financial regulation in Switzerland?',
    answer: 'FINMA (Swiss Financial Market Supervisory Authority) regulates banks, insurers, exchanges, and asset managers in Switzerland. FINMA cannot fine firms. Instead it can order disgorgement of profits, impose industry bans, and revoke licences. Its enforcement is particularly relevant to cross-border wealth management.',
    category: 'Regulator Profiles',
    slug: 'finma-enforcement-overview',
  },
  {
    question: 'What is MAS and how does it enforce financial regulation in Singapore?',
    answer: 'MAS (Monetary Authority of Singapore) serves as both central bank and financial regulator for Singapore. MAS intensified AML enforcement after the 1MDB scandal and pursues market abuse, conduct failures, and technology risk breaches. MAS also uses prohibition orders and licence revocations as enforcement tools.',
    category: 'Regulator Profiles',
    slug: 'mas-enforcement-overview',
  },
  {
    question: 'How does SEBI enforce securities regulation in India?',
    answer: 'SEBI (Securities and Exchange Board of India) regulates Indian securities markets with broad enforcement powers. RegActions tracks more than 500 SEBI enforcement actions. SEBI investigates insider trading, market manipulation, fraudulent trading and misstatement in financial statements. It can impose monetary penalties, bar entities from the securities market and direct disgorgement of unlawful gains.',
    category: 'Regulator Profiles',
    slug: 'sebi-enforcement-overview',
  },
  {
    question: 'What is the CVM and how does it enforce in Brazil?',
    answer: 'The CVM (Comissão de Valores Mobiliários) is Brazil\'s securities regulator, overseeing the country\'s securities market. With more than 600 tracked enforcement actions, the CVM pursues insider trading, market manipulation, and corporate governance failures. CVM penalties can include fines, suspensions, and bans from the securities market.',
    category: 'Regulator Profiles',
    slug: 'cvm-enforcement-overview',
  },
  {
    question: 'What is CIRO and how does it regulate investment dealers in Canada?',
    answer: 'CIRO (Canadian Investment Regulatory Organization) is Canada\'s self-regulatory organisation overseeing investment dealers and mutual fund dealers. Formed in 2023 from the merger of IIROC and MFDA, CIRO has more than 300 tracked enforcement actions. It pursues unsuitable recommendations, supervisory failures, and conduct breaches through disciplinary hearings and settlement agreements.',
    category: 'Regulator Profiles',
    slug: 'ciro-enforcement-overview',
  },

  // ── Global Enforcement (new additions) ───────────────────────────────────
  {
    question: 'How does enforcement differ between EU, APAC, and Americas regulators?',
    answer: 'Approaches differ by legal system, so compare like with like. In Australia, courts impose civil penalties in cases ASIC brings. In India, SEBI uses administrative and civil proceedings as well as criminal prosecution. In the EU, rules such as the Market Abuse Regulation apply directly in all member states. In the United States, the SEC enforces the federal securities laws.',
    category: 'Global Enforcement',
    slug: 'eu-vs-apac-vs-americas-enforcement',
  },
  {
    question: 'How do financial regulators cooperate on cross-border enforcement?',
    answer: 'Financial regulators cooperate through formal mechanisms including IOSCO\'s Multilateral Memorandum of Understanding (MMoU), EU-level coordination through ESMA and the EBA, and bilateral agreements. Cross-border cooperation has intensified since 2015, with regulators sharing intelligence, conducting parallel investigations, and coordinating simultaneous enforcement announcements against global banks.',
    category: 'Global Enforcement',
    slug: 'cross-border-enforcement-cooperation',
  },
  {
    question: 'Which regulators issue the most fines by volume versus by total value?',
    answer: 'By volume, FINRA has the most records here, with over 21,000, followed by Brazil\'s central bank (15,000), Mexico\'s CNBV (12,000), the FDIC (11,000) and the OCC (5,700). Many of those are small or non-monetary actions. By value, US authorities lead, with single penalties above US$1 billion. UK fines published since 2013, by the FCA and its predecessor in early 2013, total about £4.9 billion.',
    category: 'Global Enforcement',
    slug: 'enforcement-volume-vs-penalty-size',
  },
  {
    question: 'Which regulators are leading on consumer protection and conduct enforcement?',
    answer: 'There is no official ranking of regulators on consumer protection. The FCA\'s Consumer Duty came into force on 31 July 2023 for products open to sale or renewal. ASIC\'s 2027 priorities include protecting vulnerable consumers and small businesses. The SEC protects investors by enforcing the federal securities laws. SEBI issued a circular in February 2025 on safer participation of retail investors in algorithmic trading. In the EU, MiFID II sets product governance requirements for investment firms.',
    category: 'Global Enforcement',
    slug: 'consumer-duty-global-enforcement',
  },

  // ── EU Regulators (new additions) ────────────────────────────────────────
  {
    question: 'Why is the CSSF in Luxembourg important for fund managers?',
    answer: 'The CSSF (Commission de Surveillance du Secteur Financier) supervises Luxembourg\'s financial sector, which hosts over €5 trillion in investment fund assets. Luxembourg is Europe\'s largest fund domicile, making CSSF oversight critical for UCITS and AIFMD-regulated funds. CSSF enforcement focuses on AML compliance, fund governance, and management company obligations, with particular relevance for UK managers distributing into the EU.',
    category: 'EU Regulators',
    slug: 'cssf-luxembourg-enforcement',
  },
  {
    question: 'How do Nordic financial regulators approach enforcement?',
    answer: 'Nordic regulators including Finansinspektionen (Sweden), Finanstilsynet (Denmark and Norway), and FIN-FSA (Finland) take a proportionate, transparency-focused approach to enforcement. Nordic enforcement tends to emphasise supervisory measures and public censures alongside monetary penalties. Recent enforcement has intensified around AML following high-profile Scandinavian banking scandals including Danske Bank and Swedbank.',
    category: 'EU Regulators',
    slug: 'nordic-regulators-enforcement',
  },
  {
    question: 'Why does CySEC have over 1,000 enforcement actions?',
    answer: 'CySEC (Cyprus Securities and Exchange Commission) has an unusually high volume of enforcement actions because Cyprus became an EU gateway for retail forex and CFD brokers under MiFID passporting rules. Many firms chose Cyprus for licensing, creating a large supervised population of broker-dealers. CySEC enforcement focuses on client fund protection, marketing compliance, and AML controls for cross-border retail investment firms.',
    category: 'EU Regulators',
    slug: 'cysec-enforcement-eu-gateway',
  },

  // ── APAC Regulators (new additions) ──────────────────────────────────────
  {
    question: 'What is AUSTRAC and why are its AML fines so large?',
    answer: 'AUSTRAC (Australian Transaction Reports and Analysis Centre) is Australia\'s anti-money laundering regulator. Westpac agreed to pay A$1.3 billion in 2020 over more than 23 million breaches, mostly late or missing reports of international transfers. Penalties can be very large because the law sets a maximum for each breach, so a failure repeated across millions of transactions adds up quickly.',
    category: 'APAC Regulators',
    slug: 'austrac-aml-enforcement-australia',
  },
  {
    question: 'How does the SESC enforce securities regulation in Japan?',
    answer: 'The SESC (Securities and Exchange Surveillance Commission) investigates securities violations in Japan and recommends enforcement action to the FSA (Financial Services Agency). The SESC focuses on insider trading, market manipulation, and disclosure violations. Japan\'s enforcement model is distinctive because the SESC investigates but the FSA issues administrative penalties, creating a split between investigation and adjudication.',
    category: 'APAC Regulators',
    slug: 'sesc-japan-enforcement',
  },
  {
    question: 'How do the HKMA and SFC share enforcement responsibilities in Hong Kong?',
    answer: 'The HKMA supervises banks and the SFC regulates Hong Kong’s securities and futures markets. They also cooperate on enforcement: in December 2025 the SFC reprimanded and fined EFG Bank AG HK$10.85 million in a case announced as HKMA and SFC collaboration. A bank can therefore have to answer to both.',
    category: 'APAC Regulators',
    slug: 'hong-kong-dual-enforcement',
  },

  // ── Americas Regulators (new additions) ──────────────────────────────────
  {
    question: 'How many US financial regulators can fine the same firm?',
    answer: 'A single US financial institution can face enforcement from multiple federal and state regulators simultaneously. The SEC, CFTC, OCC, FDIC, FRB, FinCEN, and state regulators all have overlapping jurisdiction. Major banks have been fined by five or more regulators for the same underlying conduct, with combined penalties exceeding $10 billion in cases like the FX manipulation scandal.',
    category: 'Americas Regulators',
    slug: 'us-multi-agency-enforcement',
  },
  {
    question: 'How does the Ontario Securities Commission enforce in Canada?',
    answer: 'The Government of Ontario describes the Ontario Securities Commission (OSC) as Canada\'s largest capital markets regulator. The OSC investigates alleged breaches of Ontario securities law, including illegal insider trading and fraudulent claims, and can start enforcement proceedings heard by the Capital Markets Tribunal. Orders can include administrative penalties, disgorgement and trading bans.',
    category: 'Americas Regulators',
    slug: 'osc-enforcement-canada',
  },

  // ── Financial Crime (new additions) ──────────────────────────────────────
  {
    question: 'Which regulators impose the largest AML fines globally?',
    answer: 'The US imposes the largest. FinCEN\'s US$3.4 billion penalty on Binance in 2023 is its largest ever, and its US$1.3 billion penalty on TD Bank in 2024 is the largest on a bank. In Australia, Westpac paid A$1.3 billion in 2020. In the UK, NatWest was fined £264.8 million in 2021 after a criminal conviction brought by the FCA.',
    category: 'Financial Crime',
    slug: 'aml-fines-comparison-global',
    relatedArticle: 'state-of-global-aml-enforcement-h1-2026',
  },
  {
    question: 'Which regulators are most active in sanctions evasion enforcement?',
    answer: 'The US leads through OFAC, part of the Treasury, together with FinCEN and the Department of Justice, with penalties sometimes above US$100 million. In the UK, OFSI enforces sanctions law while the FCA checks firms\' sanctions controls, and fined Starling Bank £29 million in 2024 over its screening. In the EU, national authorities enforce sanctions in each member state.',
    category: 'Financial Crime',
    slug: 'sanctions-evasion-enforcement',
  },

  // ── Country research papers ──────────────────────────────────────────────
  {
    question: 'What changed in the RegActions country risk rating on 1 January 2027?',
    answer: 'Method 4.3.0 added three rules. Territories the World Bank does not cover now take an estimate for governance and political stability, based on the weakest figure among the parent country and its territories. The FATF lists set minimum ratings of 5.0 for increased monitoring and 8.0 for a call for action. A FATF listing can raise a rating but never lower it. We also moved 14 jurisdictions from World Bank 2024 figures to 2025 figures, and added Micronesia, Kiribati, Tuvalu and Puerto Rico. A changed rating does not mean the country itself changed.',
    category: 'Financial Crime',
    slug: 'country-risk-method-4-3',
  },
  {
    question: 'What is the difference between FATF technical compliance and effectiveness?',
    answer: 'Technical compliance asks whether a country has the laws and powers FATF recommends. Effectiveness asks whether they work in practice, across 11 tests such as supervising firms and prosecuting money laundering. On the ratings we used in December 2026, 81% of the marks for rules were good but only 20% of the marks for practice.',
    category: 'Financial Crime',
    slug: 'fatf-technical-compliance-vs-effectiveness',
    relatedArticle: 'global-aml-law-vs-practice-gap-2026',
  },
  {
    question: 'How often are FATF effectiveness ratings updated?',
    answer: 'Normally only when a country has a new full report, which can be many years apart. Follow-up reports can change the marks for written rules but do not normally change the marks for practice. In December 2026, 107 of 200 countries had a full report more than five years old.',
    category: 'Financial Crime',
    slug: 'fatf-effectiveness-ratings-updated',
    relatedArticle: 'global-aml-law-vs-practice-gap-2026',
  },
  {
    question: 'What is the threshold for customer checks on one-off payments?',
    answer: 'It depends on the country. In December 2026 the general limit was £12,000 in the UK, €15,000 in Germany, AED 55,000 in the United Arab Emirates and R5,000 in South Africa. Money transfers often have a lower limit, such as more than £800 in the UK. A firm must also check a customer it suspects, whatever the amount.',
    category: 'Financial Crime',
    slug: 'customer-check-threshold-one-off-payments',
    relatedArticle: 'global-aml-thresholds-by-country-2026',
  },
  {
    question: 'How long must anti-money laundering records be kept?',
    answer: 'Five years is the most common period. We found it in 86 of the 153 countries where the law gives a clear number. Another 42 countries ask for ten years or more, including Spain, Italy, Belgium, China and Brazil. Some privacy laws also require personal data to be deleted when the period ends.',
    category: 'Financial Crime',
    slug: 'aml-record-keeping-period',
    relatedArticle: 'global-aml-thresholds-by-country-2026',
  },

  // ── By Sector (new additions — revives dead category) ────────────────────
  {
    question: 'Which regulators fine banks the most?',
    answer: 'By number of actions, the FDIC and the OCC lead, each with thousands of banking enforcement actions. The largest single bank penalties come from US authorities, such as FinCEN\'s US$1.3 billion penalty on TD Bank in 2024. In the UK, large banks account for about £3.6 billion of FCA fines since 2013. Australia\'s Westpac paid A$1.3 billion in 2020.',
    category: 'By Sector',
    slug: 'banking-sector-enforcement-global',
  },
  {
    question: 'How are insurance companies regulated and fined across jurisdictions?',
    answer: 'Insurance enforcement varies significantly by jurisdiction. The FCA regulates conduct by UK insurers and can impose financial penalties. In the EU, BaFin supervises insurers in Germany and EIOPA works on insurance supervision at EU level. ASIC\'s 2027 priorities include misconduct by insurers. US insurance regulation is state-based, and the NAIC, a standard-setting organisation, is governed by the chief insurance regulators of the states.',
    category: 'By Sector',
    slug: 'insurance-sector-enforcement-global',
  },
  {
    question: 'Which regulators are fining crypto and fintech firms?',
    answer: 'The SEC has brought enforcement cases against crypto firms, and in February 2025 moved to dismiss its case against Coinbase. FinCEN imposed US$3.4 billion on Binance in 2023. UK cryptoasset businesses within the money laundering regulations must register with the FCA, which also publishes warnings. ASIC applies the Corporations Act to digital assets that are financial products, and MAS licenses digital token service providers. In the EU, MiCA applies from 30 December 2024.',
    category: 'By Sector',
    slug: 'crypto-fintech-enforcement-global',
  },
  {
    question: 'How is market abuse enforced differently across regulators?',
    answer: 'Powers differ. In the United States the SEC enforces the securities laws through civil action. In the UK, insider dealing and market manipulation can be civil offences under UK MAR or criminal offences. In the EU, national competent authorities apply the Market Abuse Regulation (MAR). In Japan the SESC investigates and either recommends an administrative penalty, which the FSA decides, or files a criminal complaint with prosecutors.',
    category: 'By Sector',
    slug: 'market-abuse-enforcement-global',
  },
];

// ── Helpers ────────────────────────────────────────────────────────────────

export function getFaqsByCategory(category: FAQItem['category']): FAQItem[] {
  return faqItems.filter(item => item.category === category);
}

const CATEGORY_ORDER: FAQItem['category'][] = [
  'Global Enforcement', 'Platform & Data', 'EU Regulators', 'APAC Regulators',
  'Americas Regulators', 'Regulator Profiles', 'Biggest Fines', 'How FCA Works',
  'By Year', 'Specific Cases', 'Financial Crime', 'By Sector', 'General',
];

export function getFaqCategories(): FAQItem['category'][] {
  const present = new Set(faqItems.map(item => item.category));
  return CATEGORY_ORDER.filter(cat => present.has(cat));
}

/** Generate FAQPage JSON-LD schema for a set of FAQ items. */
export function generateFaqSchema(items: Array<Pick<FAQItem, 'question' | 'answer'>>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: plainText(item.answer),
      },
    })),
  };
}

// ── Homepage FAQ (top 6: globally balanced mix) ──────────────────────────────

const HOMEPAGE_FAQ_SLUGS = [
  'largest-fines-globally',
  'how-many-regulators',
  'biggest-fca-fine-ever',
  'global-enforcement-trends',
  'can-fca-fine-individuals',
  'how-data-collected',
];

export function getHomepageFaqs(): FAQItem[] {
  return HOMEPAGE_FAQ_SLUGS
    .map(slug => faqItems.find(item => item.slug === slug))
    .filter((item): item is FAQItem => item !== undefined);
}

// ── Blog article → FAQ mapping ─────────────────────────────────────────────
// Maps article slugs to FAQ slugs that should appear as a FAQ section.

const ARTICLE_FAQ_MAP: Record<string, string[]> = {
  '20-biggest-fca-fines-of-all-time': ['biggest-fca-fine-ever', 'banks-fined-most-by-fca'],
  'fca-fines-2025-complete-list': ['biggest-fca-fine-2025', 'how-many-fca-fines-2025'],
  'fca-fines-database-how-to-search': ['how-fca-calculates-fines', 'what-is-fca-final-notice'],
  'fca-aml-fines-anti-money-laundering': ['fca-penalty-money-laundering', 'seven-types-financial-crime', 'aml-enforcement-global'],
  'fca-fines-banks-complete-list': ['banks-fined-most-by-fca', 'total-fca-fines-since-2013'],
  'fca-enforcement-trends-2013-2025': ['how-many-fca-fines-2025', 'total-fca-fines-since-2013', 'global-enforcement-trends'],
  'fca-final-notices-explained': ['what-is-fca-final-notice', 'what-happens-when-fca-fines-company'],
  'senior-managers-regime-fca-fines': ['smcr-and-fca-fines', 'can-fca-fine-individuals'],
  'regulatory-roundup-december-2026': ['biggest-regulatory-fines-december-2026', 'why-entain-fined-2026'],
  'fca-fines-december-2026': ['why-equifax-fined-2026', 'fca-fines-december-2026-count', 'biggest-fca-fines-2026'],
  'fca-fines-january-2026': ['biggest-fca-fines-2026', 'how-many-fca-fines-2025'],
  'fca-enforcement-outlook-february-2026': ['biggest-fca-fines-2026', 'how-fca-calculates-fines'],
  'fca-fines-february-2026': ['biggest-fca-fines-2026', 'total-fca-fines-since-2013'],
  'fca-fines-individuals-personal-accountability': ['can-fca-fine-individuals', 'smcr-and-fca-fines'],
  'fca-fines-march-2026': ['biggest-fca-fines-2026', 'how-fca-calculates-fines'],
  'fca-fines-insurance-sector': ['total-fca-fines-since-2013', 'how-fca-calculates-fines'],
  // New blog articles
  'sec-enforcement-guide-fines-data': ['sec-enforcement-overview', 'us-multi-agency-enforcement', 'enforcement-volume-vs-penalty-size'],
  'occ-enforcement-actions-complete-guide': ['occ-enforcement-overview', 'us-multi-agency-enforcement', 'banking-sector-enforcement-global'],
  'global-aml-enforcement-comparison-2026': ['aml-fines-comparison-global', 'aml-enforcement-global', 'sanctions-evasion-enforcement'],
  'eu-financial-regulators-enforcement-guide': ['cssf-luxembourg-enforcement', 'nordic-regulators-enforcement', 'cysec-enforcement-eu-gateway', 'eu-enforcement-coordination'],
  'apac-financial-enforcement-comparison': ['austrac-aml-enforcement-australia', 'hong-kong-dual-enforcement', 'sesc-japan-enforcement', 'apac-active-regulators'],
  'board-guide-aml-controls-global-enforcement': ['aml-fines-comparison-global', 'aml-enforcement-global', 'banking-sector-enforcement-global'],
  'cbi-ireland-enforcement-guide': ['cbi-enforcement-overview', 'cssf-luxembourg-enforcement'],
  'finra-ciro-sro-enforcement-comparison': ['ciro-enforcement-overview', 'osc-enforcement-canada'],
  'market-abuse-enforcement-global-comparison': ['market-abuse-enforcement-global', 'sec-enforcement-overview'],
  'switzerland-offshore-enforcement-finma-jfsc-gfsc': ['finma-enforcement-overview', 'eu-enforcement-coordination'],
  'board-guide-governance-accountability-enforcement': ['consumer-duty-global-enforcement', 'enforcement-volume-vs-penalty-size'],
  'fincen-bsa-enforcement-guide': ['aml-fines-comparison-global', 'sanctions-evasion-enforcement', 'us-multi-agency-enforcement'],
  'systems-controls-enforcement-global': ['banking-sector-enforcement-global', 'consumer-duty-global-enforcement'],
  'middle-east-enforcement-dfsa-fsra-cbuae': ['cross-border-enforcement-cooperation', 'eu-vs-apac-vs-americas-enforcement'],
  'latin-america-enforcement-cvm-cnbv-cmf': ['cvm-enforcement-overview', 'cross-border-enforcement-cooperation'],
};

export function getFaqsForArticle(articleSlug: string): FAQItem[] {
  const slugs = ARTICLE_FAQ_MAP[articleSlug];
  if (!slugs) return [];
  return slugs
    .map(faqSlug => faqItems.find(item => item.slug === faqSlug))
    .filter((item): item is FAQItem => item !== undefined);
}

// ── Yearly review → FAQ mapping ────────────────────────────────────────────
// Each yearly review gets 1-2 generic FAQ items.

export function getFaqsForYearlyArticle(_year: number): FAQItem[] {
  return [
    faqItems.find(item => item.slug === 'total-fca-fines-since-2013'),
    faqItems.find(item => item.slug === 'how-fca-calculates-fines'),
  ].filter((item): item is FAQItem => item !== undefined);
}
