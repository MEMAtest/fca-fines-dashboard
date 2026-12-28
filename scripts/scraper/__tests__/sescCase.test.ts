import { describe, expect, it } from 'vitest';
import { findTopic, sescHeadline, sescNoticeDate, sescParty, sescPenalty, sescSetAside } from '../lib/sescCase.js';

describe('SESC notices', () => {
  it('never names a company because its shares were traded', () => {
    for (const title of [
      'Recommendation for Administrative Monetary Penalty Payment Order for Insider Trading in Shares of NIPPO Corporation by an Individual Residing Abroad',
      'Recommendation for Administrative Monetary Penalty Payment Order for Insider Trading in ZOZO, Inc. Stock by an Individual Residing Abroad',
      'Recommendation for an administrative monetary penalty payment order against insider trading in the shares of THE NIPPON ROAD CO., LTD. (“Company”) by a person (“Tippee”) who was tipped by an employee',
      'Recommendation for an administrative monetary penalty payment order against market manipulation in the shares of BASE FOOD, Inc. and two other securities.',
      'Recommendation for administrative monetary penalty payment orders for insider trading by four employees of THE TAISEI CORPORATION (“Company”)',
      'Recommendation for Administrative Monetary Penalty Payment Orders against a Person for Insider Trading and an Employee for Giving Insider Information While Their Company Negotiated an Agreement with Stream Media Corporation',
      'Recommendation for an administrative monetary penalty payment order against a person for a violation in regard to making false statements in DDS CO. LTD’s disclosure documents.',
      'Filing of a Criminal Charge Regarding Insider Trading Involving Shares of Makino Milling Machine Co., Ltd.',
      'Recommendations for Administrative Monetary Penalty Payment Order for Violation of Disclosure Requirements by Large-Volume Holders of Shares of SAKAI Holdings CO., LTD.',
      'Court issuance of prohibition and stay order against the president of Mt.light (MTL).',
    ]) expect(sescParty(title), title).toBeNull();
  });

  it('names the firm a notice is against', () => {
    const named: Array<[string, string]> = [
      ['Recommendation for Administrative Monetary Penalty Payment Order for Market Manipulation in Shares of ANYCOLOR, Inc. and Four Other Securities by Sigmago Co., Ltd.', 'Sigmago Co., Ltd.'],
      ['Recommendation for an administrative monetary penalty payment order against PIXELCOMPANYZ INC. for making false statements in its disclosure documents.', 'PIXELCOMPANYZ INC.'],
      ['Recommendation for administrative disciplinary action against Stock Japan Co., Ltd.', 'Stock Japan Co., Ltd.'],
      ['Recommendation based on Inspection Results for SIVEX Corporation.', 'SIVEX Corporation'],
      ['Petition for a court injunction against Black Clover Limited and its manager.', 'Black Clover Limited'],
      ['Capital Partners Securities Co., Ltd.', 'Capital Partners Securities Co., Ltd.'],
    ];
    for (const [title, firm] of named) expect(sescParty(title), title).toBe(firm);
    expect(sescParty('Filing of a Criminal Charge Regarding Market Manipulation Case Involving Unauthorized Access', 'The suspected corporation, L&H Co., Ltd. (hereinafter referred to as “the suspected corporation”), is a company')).toBe('L&H Co., Ltd.');
  });

  it('reads both wordings of a penalty and gives none when several people are fined', () => {
    expect(sescPenalty('impose an administrative monetary penalty order of 629,840,000 yen against PIXELCOMPANYZ INC.')).toBe(629_840_000);
    expect(sescPenalty('the amount of the administrative monetary penalty applicable to the above violation is a total of 21,760,000 yen.')).toBe(21_760_000);
    expect(sescPenalty('administrative monetary penalties in the amounts as follows: (i) 620,000 yen against the Officer; and (ii) 1,240,000 yen against the Firm B.')).toBeNull();
  });

  it('drops a case the regulator later decided was no violation', () => {
    expect(sescSetAside('Note: On October 9, 2026, the Financial Services Agency issued a decision finding that there was no fact falling under any item of Article 178(1)')).toBe(true);
    expect(sescSetAside('identified a violation')).toBe(false);
  });

  it('dates a notice by its address and finds its own item on a monthly page', () => {
    expect(sescNoticeDate('https://www.fsa.go.jp/sesc/english/news/reco/20261221-1.html')).toBe('2026-12-21');
    expect(sescNoticeDate('https://www.fsa.go.jp/sesc/english/topics/202406.html')).toBeNull();
    const topics = [{ title: 'Recommendation for Administrative Disciplinary Action against Ava Trade Japan K.K.' }, { title: 'Recommendation for an administrative monetary penalty payment order against an officer of Kozosushi Co., Ltd.' }];
    expect(findTopic(topics, 'Recommendation for administrative disciplinary action against Ava Trade Japan K.K.')).toBe(topics[0]);
    expect(findTopic(topics, 'Something else')).toBeNull();
  });

  it('shortens a notice title into a readable case name', () => {
    expect(sescHeadline('Penalty order for insider trading in shares of TOYODA GOSEI Co., Ltd. (“Company”) by an employee (“Employee”) of a firm.')).toBe('Penalty order for insider trading in shares of TOYODA GOSEI Co., Ltd. by an employee of a firm');
    expect(sescHeadline('word '.repeat(80)).length).toBeLessThanOrEqual(200);
  });
});
