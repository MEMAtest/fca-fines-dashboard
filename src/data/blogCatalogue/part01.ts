// Blog catalogue segment 01: article entries moved verbatim from blogArticles.ts.
// NO React/JSX imports here.

import type { BlogArticleMeta } from "../blogArticleTypes.js";

export const blogCataloguePart01: BlogArticleMeta[] = [
  {
    id: "state-of-global-aml-enforcement-h1-2026",
    slug: "state-of-global-aml-enforcement-h1-2026",
    title: "State of Global AML Enforcement: H1 2026",
    seoTitle:
      "State of Global AML Enforcement H1 2026 | Data Study | RegActions",
    excerpt:
      "A data study built from RegActions' live enforcement and country-risk APIs: the H1 2026 regulator league table, breach trends, FCA fines up 41% year on year, and the June FATF plenary. Free to reuse under CC BY-NC 4.0.",
    content: `
## State of Global AML Enforcement: H1 2026

**Every figure in this study is drawn from RegActions' own live data APIs, retrieved on 17 July 2026, and cross-checked for internal consistency before publication.** It is a snapshot, not a forecast: where a number cannot be computed from the data we hold, we say so rather than estimate it. The study is free to reuse under CC BY-NC 4.0 with a link back to RegActions (see the licence note at the end).

A note on windows before the numbers. Our enforcement dataset can be filtered by calendar year, and the curated UK series can be split by month, but the cross-regulator dataset cannot currently be sliced to an exact half-year through the public API. So we report two clean, honest windows: a **UK (FCA) H1-on-H1 comparison** from the month-level series, and a **2026 year-to-date** cross-regulator picture (1 January to 17 July 2026) set against **full-year 2025**. Each table states its own window.

## Headline findings

- **UK enforcement is accelerating.** In the curated FCA fines series, the FCA issued **9 monetary penalties totalling £16,842,723 in H1 2026**, against **4 penalties totalling £11,941,599 in H1 2025**. That is a **+125% rise in the number of fines** and a **+41% rise in their value** year on year.
- **The largest single UK penalty of 2026 so far** is **£12,993,700 against John Wood Group PLC**, which alone accounts for more than three-quarters of the FCA's 2026 monetary-penalty total to date.
- **Globally, enforcement value is running below 2025.** Across 39 public regulators, RegActions recorded **771 enforcement actions worth £303.6m in 2026 to date**, compared with **1,519 actions worth £2.50bn across the whole of 2025**. Because 2026 is a partial year, this is a run-rate observation, not a like-for-like fall.
- **The country-risk landscape is concentrated at the top.** Of **211 scored jurisdictions**, **14 sit in the Very high band** and **25 in the Low band**; the middle two bands hold the rest. Three jurisdictions remain on the FATF blacklist and 22 on the grey list after the June plenary.

## UK enforcement: H1 2026 vs H1 2025

This is the one true like-for-like comparison the data supports, taken from the FCA monetary-penalty series split by month.

| Window | FCA fines | Total value |
| --- | --- | --- |
| H1 2025 (Jan-Jun) | 4 | £11,941,599 |
| H1 2026 (Jan-Jun) | 9 | £16,842,723 |
| Change | +125% | +41% |

All nine of the FCA's 2026 penalties to date fell in the first half of the year, so H1 2026 and 2026-to-date are the same figure for this series. The value increase is more modest than the count increase because H1 2025 was skewed by a single £9.2m March penalty, whereas H1 2026's total is spread across more, generally smaller, actions plus the £12.99m John Wood Group penalty.

## Regulator league table: 2026 to date

The table below ranks public regulators by the value of enforcement RegActions recorded between 1 January and 17 July 2026. Amounts are normalised to GBP. This cross-regulator dataset is broader than the curated FCA series above and counts enforcement actions rather than monetary penalties alone, which is why the FCA line here (73 actions, £19.9m) differs from the 9-penalty curated figure; the two series answer different questions.

| Regulator | Jurisdiction | Actions | Value (GBP) |
| --- | --- | --- | --- |
| SFC | Hong Kong | 19 | £79,245,972 |
| DNB | Netherlands | 3 | £51,106,250 |
| OSC | Canada | 6 | £50,296,098 |
| SEC | United States | 2 | £32,120,363 |
| FCA | United Kingdom | 73 | £19,868,415 |
| ECB | European Union | 9 | £19,269,500 |
| FISE | Sweden | 4 | £18,400,000 |
| BaFin | Germany | 56 | £10,263,750 |
| FINRA | United States | 137 | £8,884,574 |
| ASIC | Australia | 12 | £4,456,380 |

Across all 39 regulators with 2026 activity, the totals sum to **771 actions worth £303.6m**. Two patterns stand out. First, value and volume decouple: FINRA leads on volume (137 actions) but not on value, while a handful of large single penalties lift Hong Kong, the Netherlands and Canada up the value ranking. Second, the UK's FCA is unusually active by count within Europe, reflecting its broad definition of enforcement action beyond headline monetary penalties.

## Breach-category signals

RegActions tags each action with the regulator's own breach description. Across 2026-to-date the most frequent tags are dominated by high-volume, lower-value process categories, in particular FINRA's Acceptance, Waiver and Consent letters (114 actions) and national administrative-penalty categories. The concentration of value, by contrast, sits in a small number of market-abuse, AML-control and disclosure cases. The read-across for compliance teams is familiar: most enforcement is high-frequency and procedural, but the tail risk that moves board-level numbers is a single control-failure or market-abuse finding.

Because breach labels are regulator-specific and not yet fully harmonised across all 54 configured regulator sources, we report the pattern qualitatively here rather than publishing a cross-regulator category ranking that the underlying tags cannot yet support cleanly.

## Country-risk landscape

RegActions scores every jurisdiction 0-10 for AML, sanctions and governance risk (higher = higher risk) under a transparent v2 methodology. As of 17 July 2026, **211 jurisdictions carry a published score**; a small number of dependent territories are withheld as insufficient-data rather than guessed.

| Risk band | Jurisdictions |
| --- | --- |
| Very high | 14 |
| High | 70 |
| Moderate | 102 |
| Low | 25 |

The **Very high** band (score 7.0 and above) is led by Iran, Myanmar and North Korea, each floored at 9 by their FATF blacklisting, followed by Cuba, the Central African Republic, Venezuela and other jurisdictions combining conflict, weak governance and comprehensive sanctions exposure. The **Low** band (below 3.0) is anchored by Latvia and the United Kingdom, both scoring 1.9, alongside France, Jersey and Luxembourg.

### FATF movements at the June 2026 plenary

The FATF plenary in Paris on 17-19 June 2026 produced four changes to the monitored-jurisdiction lists:

- **Added to the grey list:** Iraq and Bosnia and Herzegovina.
- **Removed from the grey list:** Algeria and Namibia.

That leaves **22 jurisdictions on the grey list** (Jurisdictions Under Increased Monitoring) and **3 on the blacklist** (Iran, Myanmar and North Korea) going into the next plenary, scheduled for October 2026. RegActions applies a floor of 9 to blacklisted jurisdictions and 6 to grey-listed ones, so these list changes feed directly into the scores above.

## Methodology and licence

**Sources.** Every number above traces to a RegActions public API response fetched on 17 July 2026. The country-risk scores combine FATF list status and mutual-evaluation ratings, World Bank Worldwide Governance Indicators (2024 vintage), sanctions-regime coverage, and Transparency International's CPI, each cited with its retrieval date inside the API responses.

**What we did not compute.** The public enforcement API does not expose an exact H1-vs-H1 split for the full cross-regulator dataset, so the global figures are reported as 2026-to-date against full-year 2025 and should be read as run-rate context, not a half-year comparison. Only the UK FCA series supports a true H1-on-H1 comparison, and that is the only place we make one.

**Licence.** This study and its underlying data are published under [Creative Commons Attribution-NonCommercial 4.0 (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). You may reuse the figures and charts for non-commercial purposes with a visible, clickable credit to [RegActions](https://regactions.com). For commercial licensing, contact contact@memaconsultants.com.

## Sources appendix

Each figure in this study was retrieved from the following endpoints on 17 July 2026:

| Endpoint | What it provided |
| --- | --- |
| [/api/unified/stats](https://regactions.com/api/unified/stats) | All-time and per-regulator totals; the cross-regulator league table. |
| [/api/unified/stats?year=2026](https://regactions.com/api/unified/stats?year=2026) | 2026 year-to-date league table and per-regulator counts and values. |
| [/api/unified/stats?year=2025](https://regactions.com/api/unified/stats?year=2025) | Full-year 2025 baseline totals. |
| [/api/fca-fines/stats](https://regactions.com/api/fca-fines/stats) | Curated FCA 2026 penalty count, total, and largest penalty. |
| [/api/fca-fines/trends](https://regactions.com/api/fca-fines/trends) | Month-level FCA series used for the H1 2026 vs H1 2025 comparison. |
| [/api/country-risk/list](https://regactions.com/api/country-risk/list) | Band distribution, scored-jurisdiction count, FATF list status. |

Explore the data yourself through the [free registered RegActions API](https://regactions.com/developers), the [country risk hub](https://regactions.com/countries), or the [regulator data hub](https://regactions.com/regulators).
    `,
    category: "Data Studies",
    readTime: "8 min read",
    date: "July 2026",
    dateISO: "2026-07-17",
    featured: true,
    articleType: "thematic",
    keywords: [
      "global AML enforcement 2026",
      "state of AML enforcement",
      "regulator league table 2026",
      "FCA fines H1 2026",
      "FATF grey list 2026",
      "country risk data study",
      "AML enforcement statistics",
    ],
  },
  {
    id: "largest-fca-fines-history",
    slug: "20-biggest-fca-fines-of-all-time",
    title: "20 Biggest FCA Fines of All Time: Complete List & Analysis",
    seoTitle:
      "20 Biggest FCA Fines of All Time | Largest Financial Conduct Authority Penalties",
    excerpt:
      "Complete list of the 20 largest FCA fines ever issued, from Barclays' record £284 million penalty in 2015 to the £265 million NatWest money laundering conviction. Updated December 2026.",
    content: `
## The 20 Largest FCA Fines in History

**The largest FCA fine is £284,432,000, imposed on Barclays Bank in May 2015** for failings in its foreign exchange business. Since April 2013 the FCA has imposed about £4.9 billion across more than 330 fines. This list ranks the 20 largest single penalties in the RegActions record as it stood in December 2026.

## Top 20 FCA Fines - Complete List

| Rank | Firm or person | Amount | Date | Reason |
|------|------|--------|------|--------|
| 1 | Barclays Bank | £284,432,000 | May 2015 | Foreign exchange trading controls |
| 2 | National Westminster Bank | £264,772,620 | December 2021 | Money laundering offences (criminal conviction) |
| 3 | UBS | £233,814,000 | November 2014 | Foreign exchange trading controls |
| 4 | Deutsche Bank | £226,800,000 | April 2015 | LIBOR and EURIBOR misconduct |
| 5 | Citibank | £225,575,000 | November 2014 | Foreign exchange trading controls |
| 6 | JPMorgan Chase Bank | £222,166,000 | November 2014 | Foreign exchange trading controls |
| 7 | The Royal Bank of Scotland | £217,000,000 | November 2014 | Foreign exchange trading controls |
| 8 | HSBC Bank | £216,363,000 | November 2014 | Foreign exchange trading controls |
| 9 | Deutsche Bank | £163,076,224 | January 2017 | Anti-money laundering controls |
| 10 | Credit Suisse | £147,190,200 | October 2021 | Financial crime due diligence failings, Mozambique loans |
| 11 | JPMorgan Chase Bank | £137,610,000 | September 2013 | "London Whale" trading losses |
| 12 | The Bank of New York Mellon | £126,000,000 | April 2015 | Safe custody asset rules |
| 13 | Lloyds Banking Group | £117,430,600 | June 2015 | PPI complaint handling |
| 14 | Santander UK | £107,793,300 | December 2022 | Anti-money laundering controls |
| 15= | Rabobank | £105,000,000 | October 2013 | LIBOR misconduct |
| 15= | Lloyds Bank and Bank of Scotland | £105,000,000 | July 2014 | Repo rate and LIBOR misconduct |
| 17 | Standard Chartered Bank | £102,163,200 | April 2019 | Anti-money laundering controls |
| 18 | Lloyds Bank General Insurance and others | £90,688,400 | July 2021 | Home insurance renewal communications |
| 19 | The Royal Bank of Scotland | £87,500,000 | February 2013 | LIBOR misconduct (fined by the FSA, the FCA's predecessor) |
| 20 | Stewart Owen Ford | £76,000,000 | January 2019 | Keydata, the largest fine on an individual |

### What stands out

Six of the eight largest fines came from foreign exchange failings, and five of those were announced on a single day in November 2014. The National Westminster Bank penalty is different in kind: a court imposed it after the bank was convicted of money laundering offences the FCA had prosecuted.

Deutsche Bank appears twice for separate cases. The £226.8 million fine in 2015 was for benchmark manipulation. The £163.1 million fine in 2017 was for the "mirror trades" anti-money laundering failings.

## Key Lessons from the Biggest FCA Fines

### Anti-Money Laundering Remains the Primary Risk

Financial crime failings account for five of the top 20 FCA fines, second only to foreign exchange and benchmark misconduct. For a deep dive into anti-money laundering enforcement, see our [complete guide to FCA AML fines](/blog/fca-aml-fines-anti-money-laundering). Firms must recognise that robust transaction monitoring systems are not optional but essential infrastructure. Adequate KYC and customer due diligence processes need continuous investment and refinement, while suspicious activity reporting must be embedded as a core business function rather than a compliance afterthought. Regular, meaningful AML training for all relevant staff helps build the human element of defence against financial crime.

### Market Conduct and Trading Controls

The FX scandal resulted in over £1.1 billion in fines to major banks in a single coordinated action, demonstrating the FCA's willingness to pursue industry-wide misconduct. Proper information barriers between business functions are essential, as is comprehensive surveillance of trading communications. Clear, enforceable policies on handling confidential information must be supported by strong first-line controls within trading operations themselves.

### Investment in Systems and Controls

Most large fines cite inadequate systems and controls as a root cause of regulatory breaches. The message for firms is clear: investment in RegTech and compliance technology is not merely a cost centre but a critical business protection. Firms that view compliance infrastructure as discretionary spending often find themselves facing penalties that dwarf any savings from underinvestment.

## FCA Fines in Context

Since 2013, the FCA has issued about £4.9 billion in total fines. The 20 largest add up to about £3.3 billion, or 66% of the total, with an average of £163 million each. These figures underscore the material financial risk that compliance failures pose to regulated firms. For year-by-year analysis, see our [FCA enforcement trends overview](/blog/fca-enforcement-trends-2013-2025).

## Further Reading

For a comprehensive overview of how FCA enforcement works — from investigation to penalty calculation — read our [Complete Guide to FCA Enforcement & Fines](/guide/fca-enforcement).
    `,
    category: "FCA Fines List",
    readTime: "12 min read",
    date: "January 2025",
    dateISO: "2025-01-15",
    featured: true,
    keywords: [
      "biggest FCA fines",
      "largest FCA fines",
      "20 biggest FCA fines",
      "FCA fines list",
      "top FCA fines",
      "FCA fines of all time",
    ],
  },
  {
    id: "fca-fines-2025",
    slug: "fca-fines-2025-complete-list",
    title: "FCA Fines 2025: Complete List of All Penalties This Year",
    seoTitle:
      "FCA Fines 2025 | Complete List of Financial Conduct Authority Penalties",
    excerpt:
      "Every FCA fine issued in 2025, with dates, amounts and reasons: £124.2 million across 23 penalties, led by Nationwide £44.1m, Barclays £39.3m and Monzo £21.1m.",
    content: `
## FCA Fines 2025 - Complete List

**The FCA imposed £124.2 million in fines in 2025 across 23 penalties.** The largest was £44,078,500 for Nationwide Building Society in December, followed by £39,314,700 for Barclays Bank and £21,091,300 for Monzo Bank, both in July. All three were for financial crime controls.

## 2025 FCA Fines Summary

Financial crime controls made up most of the year's total by value: Nationwide, Barclays and Monzo alone account for £104.5 million. The rest is spread across market infrastructure, transaction reporting, pension transfer advice and market abuse, with more than half of all penalties falling on individuals.

## Complete List of FCA Fines 2025

| Date | Firm or person | Amount | Reason |
|------|------|--------|--------|
| Dec 2025 | Nationwide Building Society | £44,078,500 | Financial crime controls |
| Jul 2025 | Barclays Bank plc | £39,314,700 | Money laundering risk, Stunt & Co |
| Jul 2025 | Monzo Bank Limited | £21,091,300 | Financial crime controls and high-risk customers |
| Mar 2025 | The London Metal Exchange | £9,245,900 | Nickel market volatility controls |
| Jul 2025 | Barclays Bank UK plc | £3,093,600 | Financial crime checks when opening an account |
| Feb 2025 | Mako Financial Markets Partnership LLP | £1,662,700 | Financial crime controls |
| Jul 2025 | James Edward Staley | £1,107,307 | Integrity (Upper Tribunal decision) |
| Jul 2025 | Sigma Broking Limited | £1,087,300 | Transaction reporting |
| Jul 2025 | Jean-Noel Alba | £1,049,500 | Integrity |
| May 2025 | Toni Fox | £567,584 | Pension transfer advice |
| May 2025 | David Brian Price | £465,415 | Pension transfer advice |
| Dec 2025 | Russel Gerrity | £309,843 | Market abuse |
| Jan 2025 | Arian Financial LLP | £288,963 | Financial crime controls |
| Aug 2025 | Diego Urra | £223,400 | Market abuse |
| Jul 2025 | Craig Donaldson | £167,325 | Listing Rules, Metro Bank |
| Jul 2025 | David Arden | £100,950 | Listing Rules, Metro Bank |
| Oct 2025 | Neil Dwane | £100,281 | Market abuse |
| Aug 2025 | Jorge Lopez Gonzalez | £100,000 | Market abuse |
| Jan 2025 | Infinox Capital Limited | £99,200 | Transaction reporting |
| Aug 2025 | Poojan Sheth | £57,600 | Market abuse |
| Jul 2025 | Markos Theodosi Markou | £10,000 | Mortgage adviser conduct |
| Oct 2025 | Luke Coleman | £922 | Data protection offence (criminal court) |
| Sep 2025 | Nicholas Harper | £130 | Data protection offence (criminal court) |

### The largest cases

#### Nationwide Building Society - £44,078,500 (December 2025)

The FCA fined Nationwide for inadequate financial crime systems and controls between October 2016 and July 2021. Nationwide settled early and received a 30% discount. Without it the fine would have been £62,969,297.

#### Barclays Bank plc - £39,314,700 (July 2025)

Barclays was fined for failing to manage money laundering risks in its relationship with Stunt & Co, a high-risk client. A separate £3,093,600 fine on Barclays Bank UK plc covered checks it did not make before opening an account.

#### Monzo Bank - £21,091,300 (July 2025)

Monzo was fined for weak financial crime controls and for opening accounts for high-risk customers after the FCA had told it to stop.

### Ongoing Investigations in 2025

The FCA's published priorities for the year covered several areas. Consumer Duty compliance represents a major focus as the regulation beds in, while crypto asset firms face heightened scrutiny given sector-wide concerns. Payment services providers and insurance intermediaries also feature prominently in the regulator's enforcement pipeline.

## FCA Fines 2025 vs Previous Years

| Year | Total Fines | Number of Actions |
|------|-------------|-------------------|
| 2025 | £124.2m | 23 |
| 2024 | £176.0m | 27 |
| 2023 | £53.4m | 12 |
| 2022 | £215.4m | 26 |
| 2021 | £567.8m | 10 |

## 2025 Enforcement Trends

### Focus on Financial Crime

The FCA continues to prioritise AML and financial crime enforcement in 2025, maintaining the trajectory established over recent years. Several major fines have already been issued, with the regulator demonstrating that firms of all sizes face meaningful consequences for control failures in this area. For context on historical AML enforcement, see our [FCA AML fines analysis](/blog/fca-aml-fines-anti-money-laundering).

### Consumer Duty Enforcement Commences

2025 marks the first full year of Consumer Duty enforcement, bringing firms under close regulatory scrutiny. The FCA is examining product governance arrangements, assessing whether fair value assessments are robust and evidence-based, reviewing customer communications for clarity and accuracy, and evaluating how firms identify and support vulnerable customers.

### Crypto and Digital Assets

Enforcement activity against crypto firms has intensified, targeting both unregistered operators and those registered but failing AML requirements. The FCA has made clear that operating in the digital asset space does not exempt firms from meeting the same standards expected of traditional financial services providers.

## Avoiding FCA Fines in 2025

Firms seeking to minimise regulatory risk should ensure their AML controls are genuinely effective, with transaction monitoring capable of detecting suspicious activity. Consumer Duty implementation requires thorough gap analysis and meaningful remediation rather than a superficial compliance exercise. Governance structures must provide clear accountability under SM&CR — see our [SM&CR enforcement analysis](/blog/senior-managers-regime-fca-fines) — supported by appropriate investment in compliance technology and regular, role-specific training for all staff. For more context on the biggest penalties, explore our [20 biggest FCA fines of all time](/blog/20-biggest-fca-fines-of-all-time).

## How To Track 2025 FCA Enforcement From Here

The 2025 list is most useful when paired with live monitoring. Use [RegActions search](/search?q=FCA%202025) to inspect the underlying actions, [open the FCA hub](/regulators/fca) for the full regulator view, and use the weekly digest where the question is "what changed since the last committee meeting?"

Compliance teams should watch three signals:

- whether financial crime control cases keep dominating the penalty total;
- whether Consumer Duty moves from supervision into public enforcement;
- whether individual accountability cases start appearing more frequently alongside firm-level actions.

Those signals are stronger than a simple year-to-date fine total. A quiet month can still matter if the FCA is using permissions, skilled-person reviews, restrictions, or senior-manager pressure rather than headline penalties.

## Board Pack Prompts For 2025 Cases

Use the 2025 cases to create a board challenge slide with four columns: enforcement case, control failure, relevance to the firm, and evidence the firm can show today. For AML-heavy cases, the evidence should include transaction-monitoring calibration, high-risk customer review, SAR escalation, management information, and independent testing. For Consumer Duty, the evidence should include fair-value assessment, product governance, outcome monitoring, vulnerable-customer controls, and complaints learning.

The best board discussion is not "could this fine happen to us?" It is "which control evidence would we show the FCA tomorrow if this theme appeared in our sector?"

## What To Do After A New FCA Fine Lands

When a new FCA fine appears, assign it to a control owner rather than leaving it as general reading. The owner should summarise the facts, identify the failed controls, compare the facts with the firm's current process, and decide whether the issue belongs in a compliance update, risk committee pack, internal audit scope, or remediation tracker. This light triage makes enforcement monitoring operational.

## Frequently Asked Questions

### What was the largest FCA fine in 2025?

Nationwide Building Society's £44 million penalty was the largest listed 2025 FCA fine in this tracker, followed by Barclays at £39.3 million.

### What themes dominated FCA fines in 2025?

Financial crime and AML controls dominated the penalty value, with Consumer Duty, payments, crypto, and individual accountability forming important watch areas.

### Should firms only track monetary fines?

No. Monetary fines are important, but permissions cancellations, restrictions, supervisory requirements, and non-monetary actions can be equally significant for firms trying to understand regulatory pressure.

### How often should this list be reviewed?

Compliance teams should review the current-year list before each risk committee or board cycle, and after major FCA announcements. The practical value comes from asking whether a new case changes the firm's control priorities, not from counting fines in isolation.

### How can RegActions help after the initial review?

Use search for deeper case analysis, digest subscriptions for recurring monitoring, watchlists for named firms, and board packs when the annual or monthly trend needs to become a governance discussion.
    `,
    category: "FCA Fines 2025",
    readTime: "8 min read",
    date: "January 2025",
    dateISO: "2025-01-18",
    featured: true,
    keywords: [
      "FCA fines 2025",
      "FCA fines today",
      "FCA fines this year",
      "latest FCA fines",
      "recent FCA fines",
      "FCA enforcement 2025",
    ],
  },
  {
    id: "fca-fines-database-guide",
    slug: "fca-fines-database-how-to-search",
    title: "How to Search the FCA Fines Database: A Practical Guide",
    seoTitle:
      "How to Search the FCA Fines Database | RegActions Guide",
    excerpt:
      "A practical guide to searching FCA enforcement actions by firm, year, breach and amount, with links to the live database and official final notices.",
    content: `
## FCA Fines Database Guide

**The FCA fines database contains all Financial Conduct Authority penalties issued since 2013 — over 350 enforcement actions totalling £4.9 billion.** Users can search by firm name, filter by year, breach category, or penalty amount, and export data for compliance reporting. This guide explains how compliance professionals and risk managers can search and analyse FCA enforcement data effectively.

## What is the FCA Fines Database?

The FCA fines database is a searchable collection of all enforcement actions taken by the Financial Conduct Authority. The database captures full penalty values in GBP, complete firm details including names and regulatory categories, breach categories describing the types of regulatory failures involved, date information showing when fines were issued, and links to official FCA final notices for further research.

## How to Search the FCA Fines Database

### Search by Firm Name

Enter any firm name to find all FCA fines issued to that company. Searching for "Barclays" returns all Barclays fines across different years and entities, "HSBC" displays HSBC enforcement actions including both the bank and related entities, and "Lloyds" shows Lloyds Banking Group penalties throughout the regulatory period.

### Filter by Year

Select specific years to view FCA fines from that period, enabling comparison across different years and identification of enforcement trends. The database covers the full period from 2013 to the present, allowing users to track how regulatory priorities have evolved over more than a decade.

### Filter by Breach Category

Find fines by type of regulatory failure, including anti-money laundering breaches, market abuse cases, systems and controls failures, client money violations, and treating customers fairly breaches. This filtering helps compliance teams benchmark their firm's risk areas against historical enforcement patterns. For a detailed look at AML enforcement specifically, see our [FCA AML fines guide](/blog/fca-aml-fines-anti-money-laundering).

### Filter by Amount

Search for fines within specific ranges to understand the distribution of penalty severity. Options include fines over £100 million representing the most serious cases, the £10-100 million range capturing significant but not headline-grabbing penalties, and fines under £10 million which represent the majority of enforcement actions.

## FCA Fines Database Statistics

### Total FCA Fines by Year

| Year | Total Amount | Number of Fines |
|------|-------------|-----------------|
| 2014 | £1.47 billion | 40 |
| 2015 | £905.2 million | 40 |
| 2016 | £35.3 million | 23 |
| 2017 | £229.5 million | 13 |
| 2018 | £60.5 million | 15 |
| 2019 | £392.3 million | 21 |
| 2020 | £192.6 million | 13 |
| 2021 | £567.8 million | 10 |
| 2022 | £215.4 million | 26 |
| 2023 | £53.4 million | 12 |
| 2024 | £176.0 million | 27 |
| 2025 | £124.2 million | 23 |

### FCA Fines by Breach Category

Financial crime and anti-money laundering cases account for about £1.1 billion, or 22% of total fine value. Foreign exchange and LIBOR cases from 2013 to 2015 are the other large block. Most fines carry more than one breach category, so the categories overlap and do not add up to 100%. Use the breach filter in search to see the current figures for each one.

## Using the RegActions Dashboard

Our interactive dashboard provides visual analytics through charts showing fine trends over time and by category. Users can export data in CSV, Excel, and PDF formats for integration with internal reporting. Comparison tools enable year-on-year analysis to identify emerging patterns, while real-time updates ensure access to the latest enforcement actions as they are announced.

## Search Workflows For Compliance Teams

The most useful FCA fines searches usually start with a practical question rather than a keyword. A compliance analyst checking peer exposure may start with a firm name, then move into breach categories and years. A board pack owner may start with a theme such as AML, Consumer Duty, market abuse, or systems and controls, then identify the largest comparable cases. A senior manager preparing for committee discussion may search individual accountability cases and then compare them with firm-level penalties.

| Workflow | Start with | Then use | Output |
|------|------|------|------|
| Peer review | Firm or competitor name | breach category and year filters | comparable enforcement cases |
| Board reporting | breach theme | largest penalties and recent notices | challenge questions and case examples |
| Control review | AML, CASS, market abuse, Consumer Duty | firm category and regulator filters | remediation themes |
| Horizon monitoring | latest year or recent actions | digest and watchlist flows | recurring updates |

The key is to treat search as the first step in a monitoring process. A one-off search answers a question once; a digest, watchlist, or board pack keeps the evidence live.

## How To Keep The Search Evidence Useful

FCA final notices are dense, and the headline fine rarely tells the whole story. When reviewing a result, capture the firm name, penalty value, date, breach category, relevant senior-management facts, affected products, and any quoted control failures. The strongest internal reports also link back to the official notice so readers can verify the source.

RegActions is designed to shorten this workflow. Use [enforcement search](/search?q=FCA%20AML) for firm and theme discovery, [FCA regulator intelligence](/regulators/fca) for the wider FCA view, and [board packs](/board-pack) when the search needs to become a committee-ready summary.

## When To Use A Watchlist Or Digest

Use a watchlist where a specific firm, competitor, or group entity matters. Use the weekly digest where the theme matters more than one entity. For example, an MLRO may watch peer banks while also subscribing to weekly enforcement updates for AML, sanctions, and payments-firm signals.

This distinction matters for retention. The most valuable RegActions user is not the person who reads one article and leaves; it is the person who turns a search into an ongoing monitoring habit.

## Frequently Asked Questions

### Is this the official FCA fines database?

RegActions is not the FCA. It is an independent enforcement intelligence platform that organises public FCA final notices and related enforcement records so users can search, compare, and monitor them more easily. Users should still open the official FCA source notice where they need the legal source document.

### What is the best first search?

Start with the firm, theme, or year behind the question. For example, search "Barclays" for a peer or group review, "AML" for financial crime controls, or "2025" for current-year reporting.

## Official FCA Sources

The FCA publishes enforcement information through several official channels. Final Notices provide detailed findings for concluded cases — learn more in our [FCA Final Notices explained](/blog/fca-final-notices-explained) article. Decision Notices set out the regulator's reasoning, Warning Notices indicate potential enforcement action, and the Annual Enforcement Report offers high-level statistics and strategic priorities. To understand the biggest penalties in the database, see our [20 biggest FCA fines of all time](/blog/20-biggest-fca-fines-of-all-time).
    `,
    category: "Database Guide",
    readTime: "10 min read",
    date: "January 2025",
    dateISO: "2025-01-10",
    featured: true,
    keywords: [
      "how to search FCA fines database",
      "FCA fines database guide",
      "search FCA enforcement actions",
      "FCA final notices search",
      "FCA fines by firm",
    ],
  },
  {
    id: "fca-aml-fines",
    slug: "fca-aml-fines-anti-money-laundering",
    title: "FCA AML Fines: Complete Guide to Anti-Money Laundering Penalties",
    seoTitle: "FCA AML Fines | Anti-Money Laundering Penalties & Enforcement",
    excerpt:
      "Analysis of about £1.1 billion in FCA anti-money laundering and financial crime fines. Understand why anti-money laundering failures attract the largest FCA penalties.",
    content: `
## FCA AML Fines Overview

**Anti-money laundering and financial crime failings account for about £1.1 billion of FCA fines since 2013, around 22% of the total by value.** The largest is the £264.8 million National Westminster Bank penalty in 2021, which followed a criminal conviction. The largest regulatory fine is Deutsche Bank's £163.1 million in 2017.

## Why AML Failures Attract Large FCA Fines

### Regulatory Priority

The FCA views AML compliance as a fundamental obligation rather than a discretionary activity. When AML failures occur, the regulator interprets them as indicators of deeper organisational problems including poor governance structures, inadequate resourcing of compliance functions, weak risk culture at senior levels, and systemic control issues that often extend beyond AML into other regulatory areas.

### International Pressure

The UK faces significant scrutiny from international bodies regarding its AML framework. The Financial Action Task Force conducts periodic mutual evaluations that benchmark UK performance against global standards. US authorities increasingly exercise extraterritorial reach over firms with dollar clearing activities, creating dual enforcement risk. This international dimension amplifies the consequences of AML failures beyond FCA enforcement alone.

### Systemic Risk

Money laundering poses systemic risks that the FCA takes seriously in its enforcement approach. Weak AML controls facilitate organised crime, enable terrorism financing through UK financial channels, undermine market integrity by allowing illicit funds to enter legitimate commerce, and damage the UK's international reputation as a well-regulated financial centre.

## Largest FCA AML Fines

### 1. National Westminster Bank - £264,772,620 (2021)
A court imposed this fine after the bank was convicted of three offences under the Money Laundering Regulations 2007. It was the first prosecution of its kind brought by the FCA.

### 2. Deutsche Bank - £163,076,224 (2017)
Deutsche Bank failed to maintain adequate AML controls while so-called "mirror trades" moved money out of Russia. The fine would have been £229,076,224 without a 30% early settlement discount.

### 3. Credit Suisse - £147,190,200 (2021)
Credit Suisse was fined for serious failings in financial crime due diligence on loans connected to Mozambique.

### 4. Santander UK - £107,793,300 (2022)
Santander was fined for serious and persistent gaps in its AML controls for business banking customers.

### 5. Standard Chartered - £102,163,200 (2019)
The bank was fined for AML failings in its correspondent banking business and its branches in the United Arab Emirates.

### 6. Barclays Bank - £72,069,400 (2015)
Barclays was fined for poor handling of financial crime risks on a transaction for a group of politically exposed customers.

### 7. HSBC Bank - £63,946,800 (2021)
HSBC was fined for failings in its automated transaction monitoring over eight years.

### 8. Nationwide Building Society - £44,078,500 (2025)
Nationwide was fined for inadequate financial crime systems and controls between October 2016 and July 2021.

## Total FCA AML Fines by Year

These figures count fines recorded under the anti-money laundering category, so a case described only as a general controls failing is not included.

| Year | AML Fines Total | % of All Fines |
|------|-----------------|----------------|
| 2017 | £163.1m | 71% |
| 2019 | £102.2m | 26% |
| 2020 | £37.8m | 20% |
| 2021 | £476.7m | 84% |
| 2022 | £126.0m | 58% |
| 2023 | £20.6m | 39% |
| 2024 | £45.6m | 26% |
| 2025 | £106.4m | 86% |

## Common AML Failures Leading to FCA Fines

### Transaction Monitoring Deficiencies

Transaction monitoring failures feature prominently in AML enforcement cases. Common issues include inadequate automated systems that fail to detect suspicious patterns, insufficient investigation of generated alerts leading to missed suspicious activity, poor tuning and calibration of monitoring rules that creates excessive false positives while missing genuine concerns, and resource constraints that prevent timely review of flagged transactions.

### Customer Due Diligence Failures

Customer due diligence deficiencies frequently underpin AML enforcement. Firms are cited for incomplete KYC records that fail to capture necessary information, weak enhanced due diligence for higher-risk customers, failure to identify beneficial owners behind corporate structures, and inadequate ongoing monitoring that allows risk profiles to become outdated.

### Suspicious Activity Reporting

SAR-related failures attract regulatory attention, including late submissions that delay law enforcement action, inadequate internal escalation processes that prevent concerns reaching the MLRO, poor quality reports that lack actionable intelligence, and fundamental failures to act on red flags that should have prompted investigation.

### Governance and Oversight

Governance failures often accompany technical AML deficiencies. The FCA criticises lack of board engagement with AML risk, insufficient MLRO resources to fulfil the role effectively, poor business-wide risk assessment that fails to identify exposure areas, and inadequate policies that do not reflect the firm's actual risk profile.

## How to Avoid FCA AML Fines

Firms seeking to minimise AML enforcement risk should invest in modern transaction monitoring technology that can adapt to evolving threats. Adequate resourcing with sufficient trained staff is essential, as understaffed compliance functions cannot fulfil their responsibilities. Regular risk assessment keeps pace with changing money laundering methodologies, while meaningful board engagement ensures senior management understand and own AML risk. Independent testing through regular control reviews identifies weaknesses before the regulator does. Banks face particular exposure — see our [complete list of FCA fines to banks](/blog/fca-fines-banks-complete-list). For the broader enforcement picture, explore our [FCA enforcement trends analysis](/blog/fca-enforcement-trends-2013-2025).

## Further Reading

For the full picture of FCA enforcement — including how fines are calculated and the biggest penalties of all time — read our [Complete Guide to FCA Enforcement & Fines](/guide/fca-enforcement).
    `,
    category: "AML Fines",
    readTime: "11 min read",
    date: "December 2024",
    dateISO: "2024-12-20",
    keywords: [
      "FCA AML fines",
      "anti-money laundering fines",
      "AML fines UK",
      "FCA money laundering fines",
      "AML enforcement",
    ],
  },
  {
    id: "fca-fines-banks",
    slug: "fca-fines-banks-complete-list",
    title: "FCA Fines to Banks: Complete List of Banking Sector Penalties",
    seoTitle: "FCA Fines Banks | Complete List of Banking Sector Penalties",
    excerpt:
      "Complete list of FCA fines issued to banks including Barclays, HSBC, Lloyds, NatWest, and more. Twelve banking groups account for 74% of FCA fines by value.",
    content: `
## FCA Fines to Banks

**The 12 banking groups on this page account for about £3.6 billion of FCA fines since 2013, or 74% of the total by value.** NatWest Group, including RBS, has the highest total at £631 million, followed by Barclays at £530 million and Lloyds Banking Group at £455 million. Foreign exchange failings, benchmark misconduct and financial crime controls are the main causes.

## FCA Fines by Bank - Major Institutions

### NatWest Group, including RBS FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Dec 2021 | £264,772,620 | Money laundering offences (criminal conviction) |
| Nov 2014 | £217,000,000 | Foreign exchange trading controls |
| Feb 2013 | £87,500,000 | LIBOR misconduct (fined by the FSA) |
| Nov 2014 | £42,000,000 | 2012 IT failure |
| Aug 2014 | £14,474,600 | Mortgage advice |
| Jul 2013 | £5,620,300 | Transaction reporting |
| **Total** | **£631,367,520** | |

### Barclays FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| May 2015 | £284,432,000 | Foreign exchange trading controls |
| Nov 2015 | £72,069,400 | Financial crime risk |
| Jul 2025 | £39,314,700 | Money laundering risk, Stunt & Co |
| Sep 2014 | £37,745,000 | Client asset protection |
| Nov 2024 | £30,000,000 | Disclosure of 2008 capital raising |
| Dec 2020 | £26,056,400 | Treatment of customers in arrears |
| May 2014 | £26,033,500 | Gold price benchmark conflicts |
| Nov 2024 | £10,000,000 | Disclosure of 2008 capital raising |
| Jul 2025 | £3,093,600 | Account opening checks |
| Feb 2022 | £783,800 | Financial crime, corporate banking |
| **Total** | **£529,528,400** | |

### Lloyds Banking Group FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Jun 2015 | £117,430,600 | PPI complaint handling |
| Jul 2014 | £105,000,000 | Repo rate and LIBOR misconduct |
| Jul 2021 | £90,688,400 | Home insurance renewals |
| Jun 2020 | £64,046,800 | Mortgage customers in arrears |
| Jun 2019 | £45,500,000 | HBOS Reading fraud disclosure |
| Dec 2013 | £28,038,800 | Sales incentives |
| Feb 2013 | £4,315,000 | Late PPI redress payments |
| **Total** | **£455,019,600** | |

### Deutsche Bank FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Apr 2015 | £226,800,000 | LIBOR and EURIBOR misconduct |
| Jan 2017 | £163,076,224 | Anti-money laundering controls |
| Aug 2014 | £4,718,800 | Transaction reporting |
| **Total** | **£394,595,024** | |

### JPMorgan FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Nov 2014 | £222,166,000 | Foreign exchange trading controls |
| Sep 2013 | £137,610,000 | "London Whale" trades |
| **Total** | **£359,776,000** | |

### HSBC FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Nov 2014 | £216,363,000 | Foreign exchange trading controls |
| Dec 2021 | £63,946,800 | Money laundering transaction monitoring |
| May 2024 | £6,280,100 | Treatment of customers in arrears |
| **Total** | **£286,589,900** | |

### UBS FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Nov 2014 | £233,814,000 | Foreign exchange trading controls |
| Mar 2019 | £27,599,400 | Transaction reporting |
| Feb 2013 | £9,450,000 | Sale of an AIG fund |
| **Total** | **£270,863,400** | |

### Citigroup FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Nov 2014 | £225,575,000 | Foreign exchange trading controls |
| May 2024 | £27,766,200 | Trading controls |
| Aug 2022 | £12,553,800 | Market abuse surveillance |
| **Total** | **£265,895,000** | |

### Santander UK FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Dec 2022 | £107,793,300 | Anti-money laundering controls |
| Dec 2018 | £32,817,800 | Probate process |
| Mar 2014 | £12,377,800 | Investment advice |
| **Total** | **£152,988,900** | |

### Credit Suisse FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Oct 2021 | £147,190,200 | Financial crime due diligence, Mozambique |
| Jun 2014 | £2,398,100 | Financial promotions |
| **Total** | **£149,588,300** | |

### Standard Chartered FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Apr 2019 | £102,163,200 | Anti-money laundering controls |

### Nationwide FCA Fines
| Date | Amount | Reason |
|------|--------|--------|
| Dec 2025 | £44,078,500 | Financial crime controls |

## Banking Sector Fine Breakdown

Foreign exchange trading failings account for about £1.4 billion: five fines in November 2014 and the Barclays fine in May 2015. LIBOR and other benchmark cases between 2013 and 2015 add more than £500 million.

Financial crime and anti-money laundering fines are spread across the whole period and have been the main cause of large bank fines since 2017. Fines for poor treatment of customers, including PPI complaints and mortgage arrears, are fewer but appear for most of the large retail banks.

## Why Banks Face Large FCA Fines

Banks attract the largest FCA penalties for several interconnected reasons. Their systemic importance means they handle massive transaction volumes, creating significant potential for harm when controls fail. The FCA prioritises bank supervision given their central role in the financial system, resulting in more intensive scrutiny and consequently more enforcement actions. Complex banking operations span multiple risk areas from trading to payments to lending, creating numerous opportunities for regulatory breaches. Additionally, international exposure through cross-border activities brings enhanced regulatory requirements and potential for jurisdictional overlap in enforcement.

## Prevention Strategies for Banks

Effective governance forms the foundation of bank compliance, requiring clear accountability structures under SM&CR, genuine board-level compliance oversight rather than delegated responsibility, and truly independent risk functions that can challenge the first line without fear of reprisal.

Technology investment has become essential for modern banking compliance. Automated surveillance systems provide comprehensive coverage of trading activities, while advanced transaction monitoring catches suspicious patterns that manual review would miss. Real-time risk detection enables prompt intervention before issues escalate into regulatory breaches.

Culture ultimately determines whether compliance programmes succeed or fail. This requires genuine tone from the top where senior leaders visibly prioritise compliance, incentive structures that reward good conduct rather than just revenue generation, and a speak-up culture where employees feel safe reporting concerns without fear of retaliation. For insights into how the [insurance sector](/blog/fca-fines-insurance-sector) compares, or to see the [20 biggest FCA fines of all time](/blog/20-biggest-fca-fines-of-all-time), follow the links.
    `,
    category: "Banking Fines",
    readTime: "10 min read",
    date: "November 2024",
    dateISO: "2024-11-15",
    keywords: [
      "FCA fines banks",
      "FCA fines Barclays",
      "FCA fines HSBC",
      "FCA fines Lloyds",
      "FCA fines NatWest",
      "banking fines UK",
    ],
  },
  {
    id: "fca-enforcement-trends",
    slug: "fca-enforcement-trends-2013-2025",
    title: "FCA Enforcement Trends: Analysis of Fines 2013-2025",
    seoTitle: "FCA Enforcement Trends | Fines Analysis 2013-2025",
    excerpt:
      "Detailed analysis of FCA enforcement trends from 2013-2025. Track how total fines, average penalties, and regulatory focus areas have evolved.",
    content: `
## FCA Enforcement Trends 2013-2025

**FCA fines peaked at £1.47 billion in 2014, driven by the coordinated foreign exchange cases, fell to about £35 million in 2016, then rose again to £568 million in 2021.** Since taking over from the FSA in 2013, the FCA has issued about £4.9 billion across more than 330 fines. This analysis examines enforcement trends and patterns.

## Annual FCA Fines Summary

### FCA Fines by Year - Total Amounts

| Year | Total Fines | Actions | Avg Fine |
|------|-------------|---------|----------|
| 2014 | £1.47bn | 40 | £36.8m |
| 2015 | £905.2m | 40 | £22.6m |
| 2016 | £35.3m | 23 | £1.5m |
| 2017 | £229.5m | 13 | £17.7m |
| 2018 | £60.5m | 15 | £4.0m |
| 2019 | £392.3m | 21 | £18.7m |
| 2020 | £192.6m | 13 | £14.8m |
| 2021 | £567.8m | 10 | £56.8m |
| 2022 | £215.4m | 26 | £8.3m |
| 2023 | £53.4m | 12 | £4.4m |
| 2024 | £176.0m | 27 | £6.5m |
| 2025 | £124.2m | 23 | £5.4m |

The 2016 figure includes a £13.1 million additional penalty on Shay Reches, which the FCA leaves out of its own headline total for that year.

## Key Trend Analysis

### Enforcement Cycles

FCA enforcement follows recognisable patterns that compliance professionals can use to anticipate regulatory focus. The period from 2014-2015 saw the resolution of post-FSA legacy issues combined with the major FX manipulation scandal, resulting in record fine totals. From 2016-2018, the regulator entered a consolidation phase with lower volumes as major cases concluded. The period from 2019-2021 saw renewed focus on AML compliance, culminating in major bank fines including the landmark NatWest criminal prosecution. The current cycle from 2022-2025 combines Consumer Duty implementation with renewed enforcement activity.

### Average Fine Trends

A few very large cases drive the average. It was £36.8 million in 2014 because of the foreign exchange fines, and £56.8 million in 2021, when only ten fines were issued and one of them was the National Westminster Bank penalty. The lowest was £1.5 million in 2016. Since 2022 the yearly average has stayed between about £4 million and £9 million.

### Sector Shifts

Large banks account for most of the total by value in most years. Fines on individuals are far more common than their share of the total suggests, and made up more than half of all fines in 2025.

### Breach Category Trends

Anti-money laundering has remained a consistent priority throughout the FCA's existence, attracting the largest individual fines. Market abuse enforcement peaked during 2014-2015 with the FX and LIBOR cases but continues at lower levels. Consumer protection issues have received increasing focus, accelerated by Consumer Duty implementation. Operational resilience has emerged as a newer priority area, particularly following high-profile IT failures at major institutions.

## FCA Enforcement Priorities

Current focus areas for 2024-2025 centre on anti-money laundering compliance, which continues to attract the largest fines. Consumer Duty compliance represents the major new enforcement frontier as the regulation beds in. Operational resilience has become critical following several high-profile failures, while financial crime prevention encompasses a broader range of offences beyond traditional AML. Crypto asset firms face intensified scrutiny as the FCA develops its approach to digital asset regulation.

Emerging areas on the FCA's radar include ESG and greenwashing claims as sustainable finance grows, AI governance as firms deploy machine learning in decision-making, third-party risk management given increased outsourcing, and cyber resilience given the evolving threat landscape.

## Predictive Analysis

Based on observable trends, compliance teams should anticipate continued AML enforcement with no reduction in intensity — see our [AML fines analysis](/blog/fca-aml-fines-anti-money-laundering) for context — the first significant Consumer Duty fines as implementation gaps emerge, increased crypto enforcement as the sector matures, greater [individual accountability](/blog/fca-fines-individuals-personal-accountability) focus utilising SM&CR powers, and more sophisticated data-driven investigations leveraging the FCA's improved analytical capabilities.

## Further Reading

For a comprehensive overview of every aspect of FCA enforcement — from the biggest fines to sector-by-sector analysis — read our [Complete Guide to FCA Enforcement & Fines](/guide/fca-enforcement).
    `,
    category: "Trends Analysis",
    readTime: "9 min read",
    date: "January 2025",
    dateISO: "2025-01-12",
    keywords: [
      "FCA enforcement trends",
      "FCA fines history",
      "FCA fines statistics",
      "FCA fines data",
      "FCA enforcement data",
    ],
  },
  {
    id: "fca-final-notices",
    slug: "fca-final-notices-explained",
    title: "FCA Final Notices: Understanding Enforcement Decisions",
    seoTitle: "FCA Final Notices | Understanding FCA Enforcement Decisions",
    excerpt:
      "Complete guide to FCA final notices - what they are, what they contain, and how to find enforcement decisions for any firm.",
    content: `
## What are FCA Final Notices?

**A Final Notice is the FCA's formal public decision document issued at the conclusion of an enforcement action, setting out the regulatory breaches found, the penalty imposed, and the calculation methodology.** Final notices are published on the FCA website and form the permanent public record of enforcement outcomes. They contain detailed information about regulatory breaches and resulting penalties.

## What Final Notices Contain

Final notices follow a standard structure designed to provide comprehensive information about enforcement outcomes. The summary section provides an overview of the case accessible to non-specialists. Facts and matters details the FCA's detailed findings from investigation. The failings section identifies specific regulatory breaches and the firm's responsibility for them. The sanction section explains the fine amount and the rationale for its calculation. Procedural matters covers settlement details including any discount for early resolution.

Key information in every final notice includes the firm name and Financial Reference Number for identification, the fine amount in pounds sterling, the breach period showing when failings occurred, specific regulatory provisions breached such as FCA Principles or Handbook rules, aggravating and mitigating factors considered in penalty calculation, and any settlement discount applied for cooperation.

## Types of FCA Notices

Understanding the different notice types helps compliance professionals interpret regulatory communications. A final notice is issued when enforcement is complete, published on the FCA website, and contains full details of failings and the imposed fine. A decision notice is issued before a final notice when a firm disagrees with proposed action, giving the firm the right to refer the matter to the Upper Tribunal for independent review. A warning notice represents the initial notice of proposed action and is not usually published to protect the firm's reputation during the process. A supervisory notice is used for non-disciplinary actions such as imposing requirements or restrictions on a firm's permissions.

## How to Find FCA Final Notices

The FCA website provides several routes to access enforcement decisions. The enforcement news section publishes stories when major fines are announced, providing accessible summaries. The final notices database allows searching of all published notices. The regulatory decisions section covers broader enforcement outcomes beyond financial penalties.

Our FCA fines dashboard offers an alternative route to access this information, allowing users to search by firm name to find specific enforcement actions, filter by year to identify trends over time, and link directly to original notices on the FCA website for detailed reading.

## Reading a Final Notice

Understanding how to read a final notice helps extract maximum value from enforcement decisions. The penalty calculation section explains how the FCA arrived at the fine amount, typically starting with a figure based on firm revenue relevant to the breach, adjusted for seriousness based on factors like harm caused and management involvement, reduced by the standard 30% settlement discount for early resolution, and resulting in the final penalty amount.

Common themes appear repeatedly across final notices. Phrases such as "failed to take reasonable care" indicate negligence in control design or operation. "Inadequate systems and controls" suggests infrastructure failures rather than isolated incidents. "Breach of Principle X" references specific FCA Principles for Business that were violated. "Did not act with integrity" represents one of the most serious findings and typically results in higher penalties.

## Using Final Notices for Compliance

Final notices from enforcement against other firms provide valuable compliance intelligence. Reviewing notices helps identify common failure patterns that may exist in your own organisation, understand FCA expectations and enforcement priorities, benchmark your controls against the standards the regulator expects, and develop training materials using real cases that resonate with staff.

Enforcement data also supports risk assessment and planning. This information helps prioritise compliance efforts toward areas attracting regulatory attention, justify budget requests by demonstrating tangible financial risk from enforcement, update risk assessments with current regulatory priorities, and prepare for FCA visits by understanding what supervisors look for.

## Further Reading

For a comprehensive overview of the entire FCA enforcement process — from investigation through to penalty — read our [Complete Guide to FCA Enforcement & Fines](/guide/fca-enforcement).
    `,
    category: "Regulatory Guide",
    readTime: "8 min read",
    date: "October 2024",
    dateISO: "2024-10-25",
    keywords: [
      "FCA final notices",
      "FCA decision notices",
      "FCA enforcement decisions",
      "FCA warning notices",
      "FCA regulatory decisions",
    ],
  },
  {
    id: "senior-managers-regime-fines",
    slug: "senior-managers-regime-fca-fines",
    title: "Senior Managers Regime: Personal Liability & FCA Fines",
    seoTitle: "Senior Managers Regime Fines | SM&CR Personal Liability",
    excerpt:
      "How the Senior Managers & Certification Regime affects personal liability for FCA fines. Individual enforcement actions and accountability.",
    content: `
## Senior Managers Regime and FCA Fines

**Under SM&CR, the FCA can fine individuals directly — over 45 senior managers have been penalised since full implementation in 2016, with total individual fines exceeding £18 million and over 120 prohibition orders issued.** The Senior Managers and Certification Regime has transformed individual accountability in financial services, making personal liability a genuine deterrent rather than a theoretical concept.

## SM&CR Overview

The regime rests on three interconnected pillars. The Senior Managers Regime establishes individual accountability for those in senior roles, requiring regulatory approval before appointment and creating personal responsibility for defined areas of the business. The Certification Regime requires firms to certify that other key staff, while not requiring regulatory approval, are fit and proper for their roles. The Conduct Rules establish behavioural standards applicable to all staff, creating a cultural foundation for individual accountability.

Key features of the regime include Statements of Responsibilities that document each senior manager's accountabilities, the Duty of Responsibility that can make senior managers personally liable for breaches in their areas, regulatory references that follow individuals between firms, and conduct rule breach reporting that creates ongoing compliance obligations.

## Individual FCA Fines Under SM&CR

Since full implementation in 2016, the FCA has imposed about 96 fines on individuals, worth about £106 million. One case, Stewart Ford's £76 million fine in 2019, makes up most of that. The typical fine is far smaller: half are £100,000 or less. Many of these cases were decided under the older Approved Persons rules, because the conduct happened before the regime began. The FCA has issued over 120 prohibition orders preventing individuals from working in regulated roles.

Notable individual cases illustrate the regime's application. Barclays chief executive Jes Staley was fined £321,200 by the FCA in 2018, matched by the Prudential Regulation Authority, for trying to identify a whistleblower. Sonali Bank's former chief executive, Mohammad Prodhan, was fined £76,400 in 2022 over anti-money laundering failings. Pension adviser Paul Steel was fined £3,694,400 in 2023 for unsuitable pension transfer advice.

## The Duty of Responsibility

Senior managers can be held personally accountable when three conditions are met: the firm must have breached regulatory requirements, the breach must have occurred in the senior manager's area of responsibility as documented in their Statement of Responsibilities, and they must have failed to take reasonable steps to prevent or stop the breach.

The assessment of "reasonable steps" considers several factors. These include the nature and complexity of the business being managed, the resources available to the senior manager including budget and headcount, the individual's knowledge and experience relevant to the risks in question, and what actions they took to address known or emerging risks before the breach occurred.

## Protecting Yourself Under SM&CR

Maintaining comprehensive documentation provides essential protection for senior managers. This means keeping records of key decisions and the rationale behind them, documenting oversight activities including committee attendance and challenge provided, maintaining thorough handover records when responsibilities change, and evidencing instances where you challenged proposals or escalated concerns.

Strong governance practices further protect individuals. This requires clear delegation arrangements that document who is responsible for what, regular management information review with evidence of action on exceptions, escalation procedures that ensure issues reach the right level, and control testing that demonstrates ongoing verification of effectiveness.

Continuous professional development helps senior managers meet their responsibilities. Understanding the full scope of your accountabilities is essential, as is knowing the conduct rules that apply to your role. Regular refresher training keeps knowledge current, while staying updated on enforcement actions helps identify emerging regulatory expectations.

## Trends in Individual Enforcement

The FCA has clearly signalled increased focus on individual accountability. This manifests through more investigations specifically targeting senior managers rather than just firms, greater willingness to use prohibition powers that end careers in financial services, increased use of public censure that damages individual reputations even without financial penalty, and a trend toward higher individual fines that create meaningful personal deterrence.

## Further Reading

For a comprehensive overview of all aspects of FCA enforcement — from the biggest fines to sector analysis and trends — read our [Complete Guide to FCA Enforcement & Fines](/guide/fca-enforcement).
    `,
    category: "SM&CR",
    readTime: "10 min read",
    date: "September 2024",
    dateISO: "2024-09-18",
    keywords: [
      "senior managers regime",
      "SM&CR fines",
      "individual FCA fines",
      "personal liability FCA",
      "senior manager accountability",
    ],
  },
];
