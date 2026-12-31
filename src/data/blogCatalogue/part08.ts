// Blog catalogue segment 08: the first country risk analysis, the first enforcement case study and payment firm fines.
// NO React/JSX imports here.

import type { BlogArticleMeta } from "../blogArticleTypes.js";

export const blogCataloguePart08: BlogArticleMeta[] = [
  {
    id: "fatf-exits-october-2026",
    slug: "fatf-grey-list-exits-october-2026-country-risk",
    title: "Off the FATF grey list, still high risk: DR Congo, Côte d'Ivoire, Bulgaria and Monaco",
    seoTitle: "FATF Grey List Exits October 2026: What Still Drives Risk",
    excerpt: "Four countries left the FATF grey list in October 2026. Three are still on the EU high-risk list, and all four still score high on our country risk ratings.",
    content: `Bulgaria, Côte d'Ivoire, the Democratic Republic of the Congo (DR Congo) and Monaco left the grey list of the Financial Action Task Force (FATF) on 30 October 2026. Leaving means the FATF is satisfied that the agreed action plan is done. It does not mean the country is now low risk, and it does not switch off other lists.

This analysis uses our country ratings on 28 December 2026. Scores run from 0 to 10, and a higher score means higher risk.

## All four still score high or very high

DR Congo scores 7.9, Côte d'Ivoire 6.5, Bulgaria 5.7 and Monaco 5.0. Our bands place DR Congo in "very high" and the other three in "high".

The grey list is not one of the inputs for a country with a full FATF evaluation, so coming off it does not lower the score by itself. The score rests on three things: how well controls work in practice, whether the right laws are in place, and the strength of public institutions.

## Controls that work in practice are the weak point

The FATF rates eleven outcomes for how well a country's controls work. None of the four countries has a "substantial" or "high" rating on any of them.

| Country | Moderate ratings | Low ratings | Evaluation dated |
|---|---|---|---|
| Monaco | 8 of 11 | 3 of 11 | January 2023 |
| Bulgaria | 6 of 11 | 5 of 11 | July 2022 |
| Côte d'Ivoire | 3 of 11 | 8 of 11 | August 2023 |
| DR Congo | None | 11 of 11 | April 2021 |

These ratings come from the last full evaluation. The work each country did to leave the grey list came afterwards, and the ratings do not change until the next evaluation. So this part of the score is likely to lag behind progress, and it should be read with the FATF's more recent statements.

## Laws have moved faster than results

The FATF also rates 40 recommendations on whether the right laws and powers exist. Countries can ask for these to be looked at again between evaluations, so they are more up to date.

Bulgaria has no "partially compliant" or "non-compliant" ratings left in the June 2026 table. Côte d'Ivoire and Monaco each have one, on new technologies (Recommendation 15).

DR Congo has further to go. It is rated non-compliant on seven recommendations, including wire transfers (16), higher-risk countries (19) and the ownership of companies and trusts (24 and 25). It is partially compliant on eleven more.

## The EU list has not caught up

Côte d'Ivoire, DR Congo and Monaco are still on the EU list of high-risk third countries. The European Commission adopted a change on 7 December 2026 that would remove all three, along with Algeria and Namibia, but it was not in force on 27 December 2026. The same change would add Iraq, Kuwait and Papua New Guinea.

Until it is, firms under EU rules still have to treat the three as high-risk third countries. Bulgaria is an EU member state, so it is not on that list.

This is also why Monaco scores 5.0. Its three drivers work out at 4.7, and our method sets a minimum of 5.0 for any country on the EU list.

## DR Congo is also under sanctions

Both the EU and the US run sanctions programmes for DR Congo. The EU measures include an arms embargo, asset freezes and travel bans. Leaving the grey list has no effect on either programme.

We found no country sanctions programme for Bulgaria, Côte d'Ivoire or Monaco as at 27 December 2026.

## What this means for each relationship

For Bulgaria, the case for lowering a rating is the strongest of the four on the evidence here: the legal gaps are closed and no list applies. The low ratings on how controls work are the reason to do it case by case.

For Monaco, company and trust ownership deserves attention, along with the pending EU change. For Côte d'Ivoire, the question is whether the new laws are being used. For DR Congo, sanctions and the ownership gaps mean closer checks still make sense whatever the grey list says.

## What comes next

Two dates matter. One is the day the EU change takes effect, which will be published in the Official Journal. The other is the next FATF meeting in February 2027, when the lists are reviewed again.

## About the data

Ratings come from the RegActions country risk model. FATF ratings are from its published table of assessment ratings. The grey-list change is from the FATF meeting that ended on 30 October 2026. EU list status is from the European Commission's own page as at 27 December 2026. Evaluation dates are those shown in the FATF table. This is general information, not legal advice.`,
    category: "Country Risk",
    readTime: "6 min read",
    date: "28 December 2026",
    dateISO: "2026-12-28",
    articleType: "thematic",
    keywords: ["FATF grey list October 2026", "FATF grey list removed countries", "EU high-risk third countries", "Monaco FATF grey list", "Bulgaria FATF grey list", "DR Congo FATF", "Côte d'Ivoire FATF", "country risk rating"],
  },
  {
    id: "monzo-case-study",
    slug: "monzo-fca-fine-financial-crime-controls-case-study",
    title: "Monzo fine: account opening controls did not keep up with growth",
    seoTitle: "Monzo £21m FCA fine: what the Final Notice found",
    excerpt: "How the FCA's Final Notice explains Monzo's £21,091,300 fine: weak account opening checks and a broken ban on high-risk customers.",
    content: `Monzo Bank Limited grew fast on the promise of quick account opening through a phone app. On 7 July 2025 the FCA issued a Final Notice fining it £21,091,300, and announced it the next day.

The notice covers two things. Monzo breached Principle 3 between 1 October 2018 and 4 August 2020, and then broke a formal requirement on who it could accept between 5 August 2020 and 30 June 2022.

## A digital bank whose customer base outgrew its checks

Monzo was authorised in August 2016 and received full banking permissions in April 2017. It had approximately 250,000 customers in early 2017 and over 12 million personal and business customers by April 2025.

The range of products widened too, from pre-paid cards to current accounts, business banking, overdrafts, loans and money transfers. The notice gives these figures for part of that growth.

| | February 2018 | February 2022 | March 2023 |
|---|---|---|---|
| Customers | 590,000 | 5.8m | 7.4m |
| Customer deposits | £71.3m | £4.4bn | £6.0bn |
| Revenue | £2.7m | £154m | £355.6m |

The FCA's view was that key parts of the financial crime framework, particularly risk assessment and customer information, did not keep pace. It had already written to Monzo in December 2017 about limited information at account opening, unclear risk ratings and customers transacting before checks were complete.

## Customers were accepted with addresses that were never checked

For almost all of the first period, a selfie identity check was enough to open an account. Address verification was withdrawn as a control in early 2019, after Monzo concluded it did not reliably indicate criminal intent.

Some applicants gave obviously implausible addresses, including "Buckingham Palace", "10 Downing Street" and Monzo's own business address. Others used PO Boxes, foreign addresses with UK postcodes, or a UK address before having the card sent abroad.

This mattered because Monzo only meant to serve UK residents. The notice says the missing address check did not go against the guidance on the money laundering regulations at the time, but it affected Monzo's ability to keep to its own risk appetite.

Duplicate accounts were another weakness. A Skilled Person, an independent reviewer the FCA required Monzo to appoint, found 4,213 active customers who had been onboarded more than once.

## Most personal customers defaulted to "No Identified Risk"

Monzo used four risk ratings, and "No Identified Risk" was the default for every personal banking applicant. Occupation, expected activity and, for most of the period, location did not feed into the rating.

As a result, most personal customers sat in that category. The FCA said this painted a misleading picture of the financial crime risk the bank could have been exposed to.

## Due diligence did not ask what the account was for

Throughout the first period, Monzo did not obtain or assess information to establish the purpose and intended nature of its customer relationships. The Skilled Person reviewed 18 personal and 12 business files and found none with information on purpose, expected activity or duration.

For business customers, procedures did not provide for verifying all beneficial owners and persons with significant control until August 2020. A later clean-up meant verifying approximately 19,198 of them.

Enhanced due diligence was also thin. The Skilled Person found no evidence of it in nine higher risk personal files or five higher risk business files.

Monzo had no internal definition of a politically exposed person and had backlogs in reviewing flags. The Skilled Person did not consider the missing definition a regulatory breach, but said it needed improving.

## Transaction monitoring could not make up the gap

Monzo relied heavily on transaction monitoring to make up for limited checks at the start. Without knowing what activity to expect, it was harder to tell what was unusual, and very few monitoring rules used customer risk ratings.

The rules ran as Monzo intended, but alerts did not show which transactions had triggered them. Staff could also close alerts as "Undecided", and 45% of alerts were recorded that way in the first half of 2019.

The Skilled Person sampled 30 cases that had not been escalated and disagreed with the outcome of 14.

## A ban on new high-risk accounts was repeatedly breached

From 5 August 2020 a voluntary requirement, applied for at the FCA's request, stopped Monzo accepting or processing new account applications from high-risk customers. It listed 19 sub-requirements to define who was high risk.

Monzo opened 33,039 accounts in breach of the requirement. Of these, 26,325 were for high-risk customers and 6,714 were opened without the required extra steps and written reasoning.

Separately, controls were not applied, or were applied to the wrong information, in instances connected to 167,444 accounts. Monzo estimates these may have led to 34,262 high-risk customers being onboarded.

The causes were a mix of technical flaws and human error. A law firm instructed by Monzo concluded that the main root cause was governance that was not strong enough to manage the requirement, with unclear accountability and some key employees unaware of the requirement.

## How the FCA reached £21,091,300

The FCA found no financial benefit to remove at Step 1. It rated the seriousness at level 4, treated the breaches as negligent or inadvertent, and applied 15% to relevant revenue of £111,835,977.

| Step | What happened | Figure |
|---|---|---|
| 2. Seriousness | 15% of relevant revenue | £16,775,396 |
| 3. Aggravating and mitigating factors | Increased by 20% | £20,130,475 |
| 4. Deterrence | £10,000,000 added | £30,130,475 |
| 5. Settlement | 30% discount | £21,091,300 |

The aggravating factors were the FCA's published guidance, earlier anti-money laundering notices against other firms, and its December 2017 letter to Monzo. Remediation counted in Monzo's favour.

The £10,000,000 was added only to the part for breaking the requirement, which stood at £805,250 before the increase. The FCA said that figure was too low to deter and that such breaches are unlikely to be detected.

## What Monzo did to fix the problems

Monzo completed a financial crime change programme, reviewed existing customers and hired significantly more financial crime staff. In an early 2022 exercise it reviewed 217,000 customers and exited 44,163.

The Skilled Person's final report in August 2024 said all but one recommendation had been fully met, and the last was met in November 2024. The FCA lifted the remaining requirements on 26 February 2025.

The notice says Monzo made significant progress and cooperated fully with the investigation. The FCA also acknowledged its commitment to keeping an effective framework in place.

## What the notice does not say

The notice makes no finding that money was actually laundered through Monzo, and gives no sum of criminal money or customer loss. It does describe risk, and refers to fraud in places, including data suggesting Monzo received a higher share of reported fraudulent payments than its share of UK current accounts.

The fine is for breaching Principle 3 and the requirement. The notice describes gaps against the money laundering regulations, but the penalty is not imposed under them, and it announces no action against any individual.

It does not say that every one of the high-risk customers was involved in crime. Nor does it say how far the 26,325 accounts and the estimated 34,262 customers overlap, so the two should not be added together.`,
    category: "Case Study",
    readTime: "7 min read",
    date: "28 December 2026",
    dateISO: "2026-12-28",
    articleType: "forensic",
    keywords: ["Monzo fine", "Monzo FCA Final Notice", "FCA fines 2025", "financial crime controls", "customer due diligence", "customer risk assessment", "transaction monitoring", "high-risk customer restriction"],
  },
  {
    id: "payment-firm-fines",
    slug: "payment-firm-fines",
    title: "Payment firm fines: what went wrong in 15 cases",
    seoTitle: "Payment Firm Fines: What Went Wrong in 15 Cases",
    excerpt: "Some payment firms were fined millions for not reporting suspicious activity. Others lost permission over a missing registration. We read 15 official notices.",
    content: `Payment firms get into trouble in two very different ways. Some are fined millions for failing to report suspicious activity. Others lose permission to operate over basic failings, such as a missing registration or returns that were never sent. We read the official notices in 15 cases from four regulators, dated from October 2020 to February 2026.

The regulators are the US Treasury's Financial Crimes Enforcement Network (FinCEN), the UK's Financial Conduct Authority (FCA), Sweden's Finansinspektionen and Luxembourg's CSSF.

## Five US fines, one shared failure

FinCEN calls firms that move money "money services businesses". The term can cover crypto exchanges and cash carriers as well as remittance firms. In all five US cases here, the firm did not send FinCEN the suspicious activity reports the law requires.

- **Binance, USD 3.4 billion.** FinCEN found hundreds of thousands of potentially suspicious transactions, and not one report.
- **Helix, USD 60 million.** Larry Dean Harmon ran this bitcoin mixing service, which hid where coins came from. FinCEN counted at least 245,817 suspicious transactions and no reports.
- **Brink's Global Services USA, USD 37 million.** Its own staff had noted that some cash shipments looked suspicious. FinCEN found it filed no reports in the period examined.
- **Bittrex, USD 29,280,829.20.** It relied on two employees with minimal anti-money laundering training to check transactions by hand, even later in 2017, when there were 23,800 a day on average. It started in February 2014 and filed no reports until May 2017.
- **Paxful, USD 3.5 million.** It filed nothing until November 2019, and told employees not to file.

Binance, Helix, Brink's and Paxful were also not registered with FinCEN when they should have been. Paxful had registered, then let it lapse for 974 days while it carried on trading.

## The headline is not always what is owed

Four of the five US penalties were settled together with other US authorities, and FinCEN took those payments off its own figure.

| USD million | Penalty | Credited | Due to Treasury |
|---|---|---|---|
| Binance | 3,400 | 2,470 | 780 |
| Brink's | 37 | 20 | 17 |
| Bittrex | 29.3 | 24.3 | 5 |
| Paxful | 3.5 | 1.75 | 1.75 |

For Binance, a further USD 150 million is suspended. It falls due if the firm breaks its commitments to FinCEN.

## A limit that was agreed, then not built properly

The FCA fined CB Payments Limited, part of the Coinbase group, £3,503,546 in July 2024. After an FCA visit found weak financial crime controls, the firm had accepted a formal limit: it must not take on new high-risk customers. It then took on or served 13,416 of them.

The cause was ordinary. The engineers were not given complete instructions, testing was inadequate, some products and sign-up routes were missed, and early monitoring was weak. Repeated breaches went unnoticed for almost two years. The fine would have been £5,003,646 without a 30% discount for settling early.

## Five UK firms lost permission without a fine

These notices are short, and the reasons are basic.

| Firm | Main reasons the FCA gave |
|---|---|
| Stallion Money Limited | HMRC registration cancelled in 2020 and not renewed, no payment services since November 2020, returns and fees missed |
| Omdoom General Trading Limited | Not on HMRC's register, no annual return for any year from 2020 to 2024 |
| A sole trader running a money transfer business | HMRC registration cancelled in 2023, FCA not told, annual return missed |
| iCorp Global Limited | FCA not told of a new director, that director's later arrest, or a change of address, and returns missed |
| Biilz UK Ltd | No adequate safeguarding of customers' funds, and no electronic money issued since it registered in 2020 |

Three of the five were missing from the anti-money laundering register kept by HMRC, the UK tax authority. The notices explain that a firm whose only payment service is money transfer must be on that register to keep its FCA permission. Four had missed returns.

Omdoom told the FCA it had stopped trading and meant to cancel. It never sent the application. The FCA cancelled the registration because the firm was not on HMRC's register and had not sent its returns, and that decision is now public.

Biilz is the one safeguarding case in this group. It offered the FCA a safeguarding account, but the account was not in the firm's own name.

## Two Swedish licences withdrawn

Finansinspektionen withdrew Intergiro's e-money authorisation in June 2025. Its risk assessment did not ask how its own products could be used for money laundering, and it failed to report a large number of suspicious transactions. The regulator said a warning and a fine would not be enough.

Get betal lost its authorisation in January 2026. Finansinspektionen found that the firm had given inaccurate information when it applied, and that this directly affected the decision to approve it.

## A small fine can still be a useful checklist

The CSSF fined Dock Financial EUR 40,000 in July 2024 and Unzer Luxembourg EUR 145,000 in August 2022. Both followed on-site inspections of anti-money laundering controls. The CSSF said Unzer had since taken steps to fix the problems.

The Dock Financial notice sets out what was missing. A substantial part of its customers was not checked daily against sanctions lists. Suspicions in 11 customer files were reported late. The compliance team was too small for the number of customers, and its monitoring plan had no checks on key tasks outsourced to other companies in the group.

## Questions for a payment firm

- When did we last file a suspicious activity report, and does that fit the number of customers we have?
- Which registrations do we depend on, when does each expire, and who renews them?
- Have we told the regulator about every change of director, address or business?
- If we agreed a limit with a regulator, does it apply to every product and every way of signing up?
- Is the safeguarding account in our own name, and can we prove it today?

## Key Takeaways

- Reporting is the common thread in the US penalties. All five firms failed to report suspicious activity as required.
- Keep a calendar of registrations and returns. Three UK firms were not on HMRC's register and four had missed returns.
- Tell the regulator about changes yourself. iCorp Global and the sole trader both lost their registration partly because they did not.
- Test an agreed limit as you would a new product. CB Payments missed some of the ways customers could join.
- If the business has stopped, apply to cancel. Waiting can end with the FCA cancelling it in a public notice.

## About the Data

We chose these 15 cases because we could read each regulator's own notice or announcement in full. They are examples, not a complete list of payment firm penalties, so the counts describe this group only. Amounts are in the currency of each decision. Bittrex was penalised in October 2022, Helix in October 2020, Binance in November 2023, Brink's in January 2025 and Paxful in December 2025. The five UK cancellations are dated from December 2024 to February 2026.`,
    category: "Enforcement Analysis",
    readTime: "5 min read",
    date: "31 December 2026",
    dateISO: "2026-12-31",
    articleType: "thematic",
    keywords: ["payment firm fines", "payment institution", "e-money fines", "FinCEN penalties", "FCA cancellation", "suspicious activity reports", "safeguarding", "HMRC registration"],
  },
];
