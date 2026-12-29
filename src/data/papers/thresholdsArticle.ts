import type { BlogArticleMeta } from "../blogArticles.js";

export const thresholdsPaper: BlogArticleMeta = {
  id: "global-aml-thresholds-by-country-2026",
  slug: "global-aml-thresholds-by-country-2026",
  title: "AML Limits by Country: When a Payment Triggers a Check, and What Changes in 2027",
  seoTitle: "AML Thresholds by Country 2026: Checks, Owners and Records | RegActions",
  excerpt:
    "A one-off payment of R5,000 triggers a customer check in South Africa. In Germany the limit is €15,000. We compared the main anti-money laundering limits in 11 countries, and record-keeping periods in 153.",
  content: `
Firms that work in several countries often apply one set of limits everywhere. That can break the law in the stricter places. This paper compares the limits that differ most, using the official text for each country.

## One-off payments: the limits are far apart

If somebody who is not a regular customer makes one large payment, most countries require a firm to check who they are. The amount that triggers the check varies widely. South Africa starts at R5,000, about £220. Germany starts at €15,000, about £12,500.

Money transfers often have a much lower limit of their own:

- **United Kingdom:** more than £800
- **Canada:** C$1,000 or more, for an international transfer
- **Germany:** €1,000 or more
- **United Arab Emirates:** AED 3,500 or more, about £750
- **Cayman Islands:** any amount

The UK's limits have been in pounds only since 30 June 2026. Before that they were in euros, so older policies may be out of date.

## Compare the main limits

Owner limits differ too. The Cayman Islands count anybody with 10% or more of a company. Guidance in South Africa and Nigeria starts at 5%. Elsewhere 25% is common, but "25% or more" and "more than 25%" are different tests. Four people who each hold exactly 25% are all owners under the first and none are under the second.

## Two rules that are easy to mix up

**A customer check** means finding out who somebody is. It often starts at a set amount.

**Payer details** are the names and account numbers that travel with a payment. In the UK, the EU and Singapore, at least some details must travel at any amount. A small payment can fall below the limit for a customer check and still need payer details.

## Cash reports are a separate duty

Some countries also want a report of every large cash payment, even when nothing looks wrong:

- **United States:** more than $10,000
- **Canada:** C$10,000 or more
- **Brazil:** R$50,000 or more
- **South Africa:** above R49,999.99
- **Nigeria:** above ₦5 million for a person, or ₦10 million for a company

These are reporting limits. They are not the point at which you must check a customer.

## Records: 42 countries ask for ten years or more

Five years is the most common rule, in 86 of the 153 countries where the law gives a number. But 42 ask for at least ten years, including Spain, Italy, Belgium, China and Brazil. Australia and Japan ask for seven.

A group that deletes everything after five years will break the rules in some countries. Keeping everything for ten can cause the opposite problem, because some privacy laws require personal data to be deleted once the period ends.

## The EU's limits change on 10 July 2027

From that date one regulation applies directly in every EU country. It replaces limits that each country now writes into its own law. Football clubs and agents have until 10 July 2029.

Record keeping changes too. The regulation sets five years, and an authority can ask for up to five more in a particular case. EU countries that now ask every firm for longer, such as Spain, Italy and Belgium, should expect to change. Other laws may still require some records for longer.

## Dates to plan for in 2027

Four changes already have a date in law.

## Most rules apply after the customer is on board

We also sorted the rules in our database by the stage they apply to. In a typical country, 43% cover ongoing checks and 26% cover taking on a customer.

## What this means for a group policy

- **Set a floor, then list the exceptions.** One group limit works only if it is at least as strict as every country you work in.
- **Write the exact test.** Record whether it is "more than" or "or more", and the currency in the law.
- **Keep three limits apart.** Customer checks, payer details and cash reports are different duties.
- **Plan deletion by country.** Use the record-keeping period where the customer relationship is held.

## Methodology

**The 11 countries.** We read the official text for each limit on 29 December 2026. Four entries come from our rules database instead, because we could not confirm them on an official page that day: the UK and Cayman times for reporting a suspicion, Japan's owner limit and South Africa's record-keeping period. The Canadian cash report limit also comes from that database. For Brazil and the United States we did not confirm a general limit for one-off payments, so we show none.

**Record keeping.** Periods come from our database of anti-money laundering rules, as it stood on 21 December 2026. It covers 170 countries. We left out 17 where the text we hold gives no clear number for customer and payment records. A country may set longer periods for some firms or records.

**Rules by stage.** This covers the 60 countries where we have sorted at least 50 rules by stage. The figures are medians, so they do not add up to 100%. For 66 countries we hold no stage information at all.

**Exchange rates.** European Central Bank rates for 28 December 2026. The dirham and the Cayman dollar are fixed to the US dollar.

This is a comparison, not legal advice. Special limits apply to casinos, dealers in goods, crypto firms and others. Check the official text before you change a policy.
`,
  category: "Data Studies",
  readTime: "6 min read",
  date: "29 December 2026",
  dateISO: "2026-12-29",
  keywords: ["AML thresholds by country", "customer due diligence threshold", "occasional transaction threshold", "AML record keeping requirements by country", "EU AML regulation 2027", "beneficial ownership threshold"],
  articleType: "thematic",
  status: "published",
};
