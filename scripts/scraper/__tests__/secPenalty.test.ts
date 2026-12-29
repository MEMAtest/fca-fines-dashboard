import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSecCivilPenalties, parseSecCivilPenaltyAmount } from '../lib/secPenalty.js';
import { secLedeParty } from '../lib/secLedeNames.js';
import { proposeFromRelease } from '../../corrections/repairSecFullBody.js';

// Real sentences from SEC press releases (sec.gov/newsroom/press-releases/<id>), civil money penalties only.
const POSITIVE: Array<[string, string, number]> = [
  ['2024-46', 'GeaSphere agreed to pay a civil penalty of $100,000.', 100_000],
  ['2024-20', 'The Securities and Exchange Commission today announced that registered investment adviser Van Eck Associates Corporation has agreed to pay a $1.75 million civil penalty to settle charges that it failed to disclose a social media influencer’s role.', 1_750_000],
  ['2022-180', 'Without admitting or denying the SEC’s findings, RSM agreed to pay a $3.75 million penalty, to be censured, and to retain an independent consultant.', 3_750_000],
  ['2025-22', 'DCG and Moro will pay a combined $38.5 million in civil penalties to settle charges. DCG and Moro agreed to a cease-and-desist order and to pay civil penalties of $38 million and $500,000, respectively.', 38_500_000],
  ['2024-117', 'Esmark and Bouchard agreed to cease and desist and to pay civil penalties of $500,000 and $100,000 respectively.', 600_000],
  ['2024-99', 'IEP and Icahn agreed to pay $1.5 million and $500,000 in civil penalties, respectively, to settle the SEC’s charges.', 2_000_000],
  ['2023-200', 'Hyzon, Knight, and Holthausen each consented to permanent injunctions and to pay $25 million, $100,000, and $200,000, respectively, in civil penalties.', 25_300_000],
  ['2022-170', 'Boeing and Muilenburg consented to cease-and-desist orders that include penalties of $200 million and $1 million, respectively.', 201_000_000],
  ['2023-152', 'Crowe U.K., Bostock, and Stallabrass agreed to settle the charges and pay penalties of $750,000, $25,000, and $10,000, respectively, and to cease and desist.', 785_000],
  ['2020-221', 'Revolution Lighting, LaPenta, DePalma, Garner, and O’Neal consented to judgments requiring them to pay penalties of $1.25 million, $192,768, $100,000, $25,000, and $25,000, respectively.', 1_592_768],
  ['2024-210', 'The three companies agreed to cease and desist and to pay the respective civil penalties of $60,000; $195,000; and $175,000.', 430_000],
  ['2022-131', 'Each firm agreed to cease and desist, to be censured, and to pay the following penalties: JPMorgan: $1.2 million, UBS: $925,000, and TradeStation: $425,000.', 2_550_000],
  ['2024-127', 'Guarino agreed to pay disgorgement and prejudgment interest of $431,287 and a civil penalty of $100,000. Seropian agreed to pay disgorgement and prejudgment interest of $1,392,367 and a civil penalty of $300,000. Vecchio also agreed to pay disgorgement and prejudgment interest of $544,250 and a civil penalty of $90,000.', 490_000],
  ['2024-36', 'The firms agreed to settle the SEC’s charges and pay $400,000 in total civil penalties. Delphia agreed to pay a civil penalty of $225,000, and Global Predictions agreed to pay a civil penalty of $175,000.', 400_000],
  ['2022-161', 'The firms agreed to pay the following monetary relief: BNY: $656,833.56 in disgorgement plus prejudgment interest and a $300,000 penalty; TD: $52,955.92 in disgorgement plus prejudgment interest and a $100,000 penalty; and Jefferies: $43,215.22 in disgorgement plus prejudgment interest and a $100,000 penalty.', 500_000],
  ['2019-267', 'The order requires BCOT to cease and desist from committing or causing any violations of the registration provisions of the federal securities laws, and imposes a $250,000 penalty.', 250_000],
  ['2013-128', 'The Securities and Exchange Commission today obtained a $13.9 million penalty against former Goldman Sachs board member Rajat K. Gupta for illegally tipping corporate secrets.', 13_900_000],
  ['2023-31', 'The Options Clearing Corporation (OCC) will undertake remedial efforts and pay $17 million in penalties to settle charges. In addition to the $17 million penalty, OCC has undertaken several remedial measures. In a September 2019 settled action, the SEC charged OCC with failing to establish policies and imposed remedial measures and a $15 million penalty.', 17_000_000],
  ['2022-94', 'SCWorx has agreed to a settlement, subject to court approval, that includes permanent injunctions, the payment of a $125,000 penalty, and disgorgement of $471,000 with prejudgment interest of $32,761.56.', 125_000],
  ['2022-27', 'Taberna agreed to pay disgorgement of $13 million, prejudgment interest of $2 million, and a penalty of $6.5 million, and will not act as an investment adviser for three years.', 6_500_000],
];

describe('parseSecCivilPenalties: imposed civil money penalties', () => {
  it.each(POSITIVE)('%s', (_id, text, expected) => {
    expect(parseSecCivilPenaltyAmount(text)).toBe(expected);
  });
  it('keeps the penalty and ignores disgorgement / interest in the same release', () => {
    const body = 'Seilhan agreed to return $105,409 of ill-gotten gains, plus $13,300 of prejudgment interest, and pay a civil penalty of $105,409.';
    expect(parseSecCivilPenaltyAmount(body)).toBe(105_409);
  });
});

describe('parseSecCivilPenalties: never a fine', () => {
  const NEGATIVE: Array<[string, string]> = [
    ['disgorgement only', 'The proposed final judgment orders them to jointly and severally pay $1,681,090 in disgorgement and $136,620.96 in prejudgment interest.'],
    ['disgorgement and interest only', 'Without admitting or denying the charges, they agreed to pay a combined total of $4.1 million in disgorgement and prejudgment interest.'],
    ['seeks penalties, no final amount', 'The complaint seeks permanent injunctions, penalties, disgorgement plus prejudgment interest, and an officer-and-director bar against Kokorich.'],
    ['seeks a penalty with a figure in the sentence', 'The SEC’s complaint seeks a civil penalty against the defendant and disgorgement of $2 million.'],
    ['fair fund / investor return', 'Macquarie Capital (USA) Inc. has agreed to settle the SEC’s charges by paying $15 million and separately covering the costs of setting up a Fair Fund to compensate investors.'],
    ['combined sum of disgorgement and penalties', 'The court ordered Woodbridge and its former owner to pay $1 billion in penalties and disgorgement for operating a Ponzi scheme.'],
    ['statutory maximum', 'The maximum penalty imposed is $500,000.'],
    ['another agency parallel penalty', 'FINRA today announced a related settled action against ICBCFS in which the firm agreed to pay a $5.3 million penalty.'],
    ['earlier unrelated action', 'The SEC previously obtained a record $92.8 million penalty against Rajaratnam for prior insider trading charges.'],
    ['floor only', 'The advisers agreed to settle the SEC’s charges and pay combined penalties of over $1 million, are BiscayneAmericas Advisers L.L.C. and Garrison Investment Group.'],
    ['equal penalties "each", payers unknown', 'Christensen and Matic further agreed to each pay a $200,000 penalty as well as to the imposition of permanent officer and director bars.'],
    ['penalties merged with other relief', 'Southwell agreed to pay more than $1 million in penalties, disgorgement and prejudgment interest.'],
    ['range, no single figure', 'Bradesco, Credicorp, InSight, and Monex agreed to pay civil penalties ranging from $20,000 to $30,000.'],
  ];
  it.each(NEGATIVE)('%s stays null', (_label, text) => {
    expect(parseSecCivilPenaltyAmount(text)).toBeNull();
  });
  it('reports why a penalty-looking figure was rejected', () => {
    expect(parseSecCivilPenalties('The firm could face a civil penalty of $5 million.').rejected.length).toBeGreaterThan(0);
  });
  it('is null for empty text', () => {
    expect(parseSecCivilPenaltyAmount('')).toBeNull();
    expect(parseSecCivilPenaltyAmount(null)).toBeNull();
  });
});

describe('secLedeParty: names from the opening of the full release', () => {
  it('takes a respondent named in the lede', () => {
    expect(secLedeParty('SEC Sanctions Florida-Based Auditor for Circumventing Rules', 'The Securities and Exchange Commission today sanctioned a Florida-based auditor. The SEC finds that Elliot Berman attempted to circumvent this auditor rotation requirement.')?.name).toBe('Elliot Berman');
  });
  it('refuses a headline about several parties', () => {
    expect(secLedeParty('SEC Charges Six Individuals With Insider Trading', 'The SEC alleges that Christopher Saridakis violated a duty of trust as CEO of the marketing solutions division.')).toBeNull();
  });
  it('never takes a separately charged or criminally charged person', () => {
    expect(secLedeParty('SEC Charges Former Brokerage CEO', 'The U.S. Attorney’s Office today announced criminal charges against William Quigley. The SEC charged Jane Roe.')).toBeNull();
  });
});

describe('proposeFromRelease: whole page', () => {
  const page = (body: string) => `<html><body><div class="field--name-field-sub-title">Subtitle</div><div class="field--name-body"><p>${body}</p></div></body></html>`;
  it('fills the penalty and ignores disgorgement for a row with no amount', () => {
    const html = page('The SEC charged Acme Capital LLC. Acme Capital LLC agreed to pay disgorgement of $2 million and a civil penalty of $750,000.');
    expect(proposeFromRelease({ breach_type: 'SEC Charges Acme', firm_category: 'Firm or Individual', amount: null }, html).amount).toBe(750_000);
  });
  it('leaves a stored amount alone', () => {
    const html = page('Acme agreed to pay a civil penalty of $750,000.');
    expect(proposeFromRelease({ breach_type: 'x', firm_category: 'Firm or Individual', amount: '5' }, html).amount).toBeNull();
  });
  it('leaves a litigation release that only seeks penalties null', () => {
    const html = page('The SEC’s complaint seeks permanent injunctions, civil penalties, and disgorgement against the defendant.');
    expect(proposeFromRelease({ breach_type: 'SEC Charges X', firm_category: 'Firm or Individual', amount: null }, html).amount).toBeNull();
  });
});

describe('itemised relief, restated lede figures and boilerplate (2026-12 residual review)', () => {
  const cases: Array<[string, string, number | null]> = [
    // each relief item carries its own figure, so "a penalty of $14 million" is separate
    ['2012-76', 'The order requires UBS Puerto Rico to pay $11.5 million in disgorgement, $1.1 million in prejudgment interest, and a penalty of $14 million.', 14_000_000],
    ['2018-174', 'Without admitting or denying the findings, Sanofi agreed to a cease-and-desist order and to pay $17.5 million in disgorgement, $2.7 million in prejudgment interest, and a civil penalty of $5 million.', 5_000_000],
    // the lede states the penalty and the order restates it for the same payer: one penalty, not two
    ['2023-46', 'The company has agreed to pay a $15 million civil penalty to settle the SEC’s charges. Rio Tinto consented to the SEC’s order. Rio Tinto agreed to pay a $15 million civil penalty.', 15_000_000],
    // pure boilerplate about other cases is not this release’s penalty
    ['2013-95', 'NASDAQ has agreed to settle the SEC’s charges by paying a $10 million penalty. These enforcement actions have resulted in more than $1.98 billion in penalties, disgorgement, and other monetary relief for investors.', 10_000_000],
  ];
  it.each(cases)('%s', (_id, text, expected) => {
    expect(parseSecCivilPenaltyAmount(text)).toBe(expected);
  });

  it('still refuses a single merged figure', () => {
    expect(parseSecCivilPenaltyAmount('To settle the SEC’s charges, the two Kraken entities agreed to pay $30 million in disgorgement, prejudgment interest, and civil penalties.')).toBeNull();
  });

  it('does not count another agency or parallel actions', () => {
    expect(parseSecCivilPenaltyAmount('Interactive Brokers will pay an $11.5 million penalty to settle charges. In parallel actions, FINRA and the CFTC announced penalties of $15 million and $11.5 million, respectively.')).toBe(11_500_000);
  });
});

it("leaves out a penalty paid in a parallel criminal matter", () => {
  expect(parseSecCivilPenaltyAmount("Avon agreed to pay disgorgement of $52,850,000. In the parallel criminal matter, Avon entities agreed to pay $67,648,000 in penalties.")).toBeNull();
});

describe("a repayment ordered from someone else", () => {
  it("is never the penalty of the person newly charged", () => {
    const body =
      "The Securities and Exchange Commission today charged Person A for an alleged role in a fraudulent scheme. " +
      "The complaint seeks permanent injunctive relief, disgorgement of ill-gotten gains with prejudgment interest, and civil penalties. " +
      "The final consent judgment entered against Person B in September 2025 ordered him to pay more than $31 million in disgorgement, " +
      "with that amount deemed satisfied by restitution ordered as part of a parallel criminal case.";
    expect(parseSecCivilPenaltyAmount(body)).toBeNull();
  });
});

it("an ambiguous release never erases an amount that is already stored", () => {
  expect(parseSecCivilPenaltyAmount("Smith and Jones each agreed to pay civil penalties of $100,000.")).toBeNull();
  const scraper = readFileSync("scripts/scraper/scrapeSec.ts", "utf8");
  expect(scraper).toContain("preserveExistingEnrichmentWhenIncomingAmountNull: true");
});
