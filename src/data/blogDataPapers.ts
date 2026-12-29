// Long research papers and the how-to guide. Figures come from src/data/papers and are tested against it.
// Pictures are placed by heading in src/components/article/papers/index.tsx.
// NO React/JSX imports here.

import type { BlogArticleMeta } from "./blogArticles.js";
import { thresholdsPaper } from "./papers/thresholdsArticle.js";

export const paperArticles: BlogArticleMeta[] = [
  {
    id: "global-aml-law-vs-practice-gap-2026",
    slug: "global-aml-law-vs-practice-gap-2026",
    title: "Strong AML Laws, Weak Practice: What FATF's Scores Show for 200 Countries",
    seoTitle: "AML Laws vs Practice: FATF Scores for 200 Countries | RegActions",
    excerpt:
      "Most countries have the anti-money laundering laws FATF asks for. Far fewer get good marks for making them work. We compared both scores for 200 countries, and checked how old each one is.",
    content: `
FATF, the body that sets the world's anti-money laundering standards, gives every country two sets of marks. One is for its written rules. The other is for whether those rules work in practice.

The two sets tell very different stories. Across 200 countries, 81% of the marks for written rules are good. Only 20% of the marks for practice are.

## Most countries pass on paper and struggle in practice

A country gets up to 40 marks for its rules and 11 for practice. For practice, FATF uses four marks: High, Substantial, Moderate and Low. This paper counts High and Substantial as good.

**83 countries have no good mark for practice.** Eight of those have good marks for every written rule: the Bahamas, Bulgaria, the British Virgin Islands, the Cayman Islands, Kyrgyzstan, Mauritius, Mongolia and Uruguay.

No good marks does not mean nothing works. Of the 83, 61 have at least one Moderate, which FATF defines as achieving the goal to some extent, with major improvements needed. The other 22 have Low on every test.

The United States is the one exception to the pattern. Its December 2026 report gives it good marks on 30 of 40 rules but 9 of 11 practice tests, so it does better in practice than on paper.

## Checks by firms are the weakest point

One of the 11 tests asks whether banks and other firms carry out proper checks on customers and report what looks wrong. **Only 5 of 186 countries did well on it: Albania, Aruba, Poland, Spain and Vatican City.** Another 111 were marked Moderate and 70 Low.

Supervision is close behind, with good marks for 11 countries. The best result is for working with other countries, where 85 did well.

This matters more to a firm than the overall score. If you rely on a bank or an introducer in another country, these are the tests that describe the checks you are relying on.

## Two scores, two different dates

A country can ask for its written rules to be marked again after it changes its law. Practice marks normally stay as they were until the next full report. So the two scores on one country page can be years apart.

- 141 of the 200 countries have had their rules re-marked since their full report.
- 107 countries have a full report that is more than five years old.
- Norway and Spain have the oldest, both from December 2014.

An old practice mark is not wrong, but it describes the country as it was then. A country may have improved since, or slipped back.

## Check a country yourself

Pick a country to see both scores, all 11 practice marks and the date of the report behind them.

## What this means for a country risk assessment

- **Do not treat a high rules score as comfort.** It tells you the law exists, not that anyone applies it.
- **Look at the test that matches your exposure.** For a correspondent bank, look at supervision and firms' own checks. For a company structure, look at who owns companies.
- **Write down the date.** A score from 2017 needs newer evidence beside it, such as recent fines or a listing decision.
- **Do not average the two scores.** The gap between them is the useful part.

## Methodology

**Source.** FATF's published ratings, using the version dated 3 November 2026 for reports under its 2013 method and later published reports for countries assessed since. The copy used here covers 200 countries and territories.

**Rules.** The share of FATF's 40 Recommendations rated Compliant or Largely Compliant. Recommendations that do not apply to a country are left out. The 81% is the share of all marks, not of countries.

**Practice.** The share of the 11 Immediate Outcomes rated High or Substantial.

**Dates.** FATF's table gives the month each report was published. The assessors' visit was usually several months earlier.

**Two methods.** 186 countries have been assessed under FATF's 2013 method and 14 under its 2022 method. The newer method changed what two of the practice tests cover, so the test-by-test chart uses only the 186. The plain names for the tests are ours.
`,
    category: "Data Studies",
    readTime: "5 min read",
    date: "29 December 2026",
    dateISO: "2026-12-29",
    keywords: ["FATF effectiveness ratings by country", "FATF technical compliance", "FATF mutual evaluation ratings", "AML effectiveness", "country risk assessment AML"],
    articleType: "thematic",
    status: "published",
  },
  thresholdsPaper,
  {
    id: "how-to-use-regactions-country-risk",
    slug: "how-to-use-regactions-country-risk",
    title: "How to Use RegActions: From a Country Rating to a Board Decision",
    seoTitle: "How to Use RegActions for Country Risk Decisions | RegActions",
    excerpt:
      "A six-step guide with pictures. Look up a country, see which rules apply to you, record your own view, get alerts and take the result to your board.",
    content: `
A country rating is only useful if it changes what your firm does. This guide follows one country, Vietnam, from its rating to a paper for the board. Each picture opens the page it shows.

Everything here is free to read. A free sign-up is needed to download files and to save your own ratings.

## 1. Read the rating and the reasons

Open a country and start with the score out of 10. Then read the reasons under it. Two countries can both score 6 for very different reasons, and the reasons decide which checks you need.

The bar under the score shows whether the country is on an official list and whether it faces sanctions. Under "What this means for your firm" you will find steps for new customers, payments and ongoing checks.

[Open the Vietnam rating](/countries/vietnam)

## 2. See which rules apply to you

A rating is our view. The law is separate. Select "Which rules apply to you?" and choose the UK, the EU, France or the US to see what the law there asks of a firm because of that country.

Each duty names the law and links to the official text. If we found no duty, the page says so. [See all the rules in one place](/countries/rules).

## 3. Keep a record where you disagree

Your firm may know something we do not. In "Your list" you can give a country your own rating and write down why. We keep the date and what our rating was that day, and flag the entry when an official list or our rating changes later.

This list needs a free account, and only that account can see it. Download it as an Excel file when you need to share it or keep it on file.

## 4. Get told when something changes

Add the countries you work with to the watchlist. We check them every day and send one email when a FATF listing, sanctions, an EU list or our rating changes. The email says what it was, what it is now and why.

You do not need an account, and you can unsubscribe from any email.

## 5. Learn from real cases

Ratings say where risk may be. Fines show what went wrong. Start with your industry to see which failings regulators punish most, then open a case and compare it with your own controls.

You can also [search every fine](/fines) by country, regulator or subject.

## 6. Take it to your board

The board pack builder asks for your type of firm and what the paper is for, then puts relevant cases, themes and questions into a PDF. Type your rating decisions from step 3, and what you want the board to approve, into the box for committee decision notes.

UK payments and e-money firms can also try our [country decision pack](/countries/vietnam/decision-pack), which is a pilot. It records the exposure to one country, your controls and whether you decided to hold, decline or go ahead.

## What this means: a rating is a starting point

- **Look past the country.** A customer, a product or a payment route can be much riskier or safer than the country.
- **Check the date and the gaps.** Each country page lists its sources and says when information is missing.
- **It is not legal advice.** Use the official links to confirm any duty before you act on it.

You can read [how countries are scored](/countries/methodology), including the weights and limits.
`,
    category: "Regulatory Guide",
    readTime: "4 min read",
    date: "29 December 2026",
    dateISO: "2026-12-29",
    keywords: ["country risk assessment tool", "country risk rating AML", "board pack compliance", "country risk watchlist", "RegActions guide"],
    articleType: "thematic",
    status: "published",
  },
];
