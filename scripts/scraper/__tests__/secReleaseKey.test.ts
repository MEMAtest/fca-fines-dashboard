import { describe, expect, it } from 'vitest';
import { alignSecRecordsToStored, secReleaseKey, type StoredSecIdentity } from '../lib/secReleaseKey.js';
import { planSecDuplicateSuppressions, type CanonicalSecRow } from '../../corrections/suppressSecDuplicateReleases.js';
import { judgeStoredAmount } from '../../corrections/reviewSecStoredAmounts.js';

const BP_SHORT = 'https://www.sec.gov/newsroom/press-releases/2012-2012-231htm';
const BP_SLUG = 'https://www.sec.gov/newsroom/press-releases/2012-2012-231htm-bp-pay-525-million-penalty-settle-sec-charges-securities-fraud-during-deepwater-horizon-oil-spill';

describe('secReleaseKey', () => {
  it('maps every URL form of one release to one key', () => {
    expect(secReleaseKey(BP_SHORT)).toBe('2012-2012-231htm');
    expect(secReleaseKey(BP_SLUG)).toBe('2012-2012-231htm');
    expect(secReleaseKey('https://www.sec.gov/newsroom/press-releases/2024-73')).toBe('2024-73');
    expect(secReleaseKey('https://www.sec.gov/newsroom/press-releases/2025-141-sec-charges-canadian-citizen-fraud-schemes-targeted-retail-investors-discord')).toBe('2025-141');
    expect(secReleaseKey('https://www.sec.gov/newsroom/press-releases/2024-73?x=1')).toBe('2024-73');
  });
  it('is null for non press-release URLs', () => {
    expect(secReleaseKey('https://www.sec.gov/litigation/admin/2018/33-10561.pdf')).toBeNull();
    expect(secReleaseKey(null)).toBeNull();
  });
});

describe('alignSecRecordsToStored: no second copy of a stored release', () => {
  const stored: StoredSecIdentity[] = [
    { content_hash: 'old', source_url: BP_SHORT, final_notice_url: 'https://www.sec.gov/news/speech/2012/spch111512rk.htm', firm_category: 'Unnamed party', amount: null, created_at: '2026-03-26' },
    { content_hash: 'good', source_url: BP_SHORT, final_notice_url: 'https://www.sec.gov/news/speech/2012/spch111512rk.htm', firm_category: 'Firm or Individual', amount: '1050000', created_at: '2026-04-27' },
  ];
  const record = { contentHash: 'new', sourceUrl: BP_SLUG, finalNoticeUrl: 'https://www.sec.gov/litigation/complaints/2012/comp-pr2012-231.pdf' };
  it('re-points a slug-URL record at the best stored row', () => {
    expect(alignSecRecordsToStored([record], stored)[0]).toEqual({ contentHash: 'good', sourceUrl: BP_SHORT, finalNoticeUrl: 'https://www.sec.gov/news/speech/2012/spch111512rk.htm' });
  });
  it('leaves a record whose hash is already stored, and a release not stored yet', () => {
    expect(alignSecRecordsToStored([{ ...record, contentHash: 'old' }], stored)[0].contentHash).toBe('old');
    const fresh = { contentHash: 'x', sourceUrl: 'https://www.sec.gov/newsroom/press-releases/2026-120-new-case', finalNoticeUrl: null };
    expect(alignSecRecordsToStored([fresh], stored)[0]).toEqual(fresh);
  });
});

describe('planSecDuplicateSuppressions', () => {
  const row = (id: string, url: string, firm: string, cat: string, amount: string | null, created: string): CanonicalSecRow =>
    ({ id, source_url: url, firm_individual: firm, firm_category: cat, amount_original: amount, has_verified_amount_override: false, date_issued: '2012-11-30', created_at: created });
  it('keeps the named row with an amount and suppresses the other URL form', () => {
    const plan = planSecDuplicateSuppressions([
      row('a', 'https://www.sec.gov/newsroom/press-releases/2012-2012-248htm', 'Brazilian Ex-Banker', 'Firm or Individual', '5179890.96', '2026-03-26'),
      row('b', 'https://www.sec.gov/newsroom/press-releases/2012-2012-248htm-brazilian-ex-banker-pay-51-million-insider-trading-burger-king-stock', 'Unnamed party (SEC)', 'Unnamed party', '5179890.96', '2026-09-30'),
    ]);
    expect(plan).toEqual([{ id: 'b', keep: 'a', key: '2012-2012-248htm|2012-11-30' }]);
  });
  it('does nothing for distinct releases', () => {
    expect(planSecDuplicateSuppressions([
      row('a', 'https://www.sec.gov/newsroom/press-releases/2024-73', 'A', 'Firm or Individual', null, '2026-03-26'),
      row('b', 'https://www.sec.gov/newsroom/press-releases/2024-74', 'B', 'Firm or Individual', null, '2026-03-26'),
    ])).toEqual([]);
  });
});

describe('judgeStoredAmount', () => {
  it('flags a stored total that is more than the civil penalty (Terraform-style)', () => {
    const body = 'Terraform and Kwon agreed to disgorgement of $4 billion and prejudgment interest of $400 million. Terraform agreed to pay a civil penalty of $420 million and Kwon a civil penalty of $80 million.';
    const j = judgeStoredAmount(4_900_000_000, body);
    expect(j.verdict).toBe('differs');
    expect(j.penalty).toBe(500_000_000);
  });
  it('accepts a stored amount equal to the penalty', () => {
    expect(judgeStoredAmount(100_000, 'GeaSphere agreed to pay a civil penalty of $100,000.').verdict).toBe('supported');
  });
  it('reports a stored amount with no penalty text at all', () => {
    expect(judgeStoredAmount(1_000_000_000, 'The court ordered the defendants to pay $1 billion in disgorgement.').verdict).toBe('no-penalty-text');
  });
});
