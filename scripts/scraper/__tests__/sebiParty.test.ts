import { describe, expect, it } from 'vitest';
import { extractSebiParty } from '../scrapeSebi.js';

describe('SEBI order titles', () => {
  it('files an order under the party it is against, not the company the case is about', () => {
    expect(extractSebiParty('Final Order in respect of Mr. Jyotiranjan Panda in the matter of Magnox Infraprojects Limited')).toBe('Mr. Jyotiranjan Panda');
    expect(extractSebiParty('Order in respect of GRD Commodities Limited in the matter of NSEL')).toBe('GRD Commodities Limited');
    expect(extractSebiParty('Order in respect of Mr. Satyanarayana Murthy Karuturi and two others in the matter of insider trading in the scrip of Apex Frozen Foods Ltd.')).toBe('Mr. Satyanarayana Murthy Karuturi');
  });

  it('still names the company when the order is about the company itself', () => {
    expect(extractSebiParty('Final Order in the matter of EKI Energy Services Ltd.')).toBe('EKI Energy Services Ltd');
    expect(extractSebiParty('Final Order in respect of Oro Financial Consultants Private Limited')).toBe('Oro Financial Consultants Private Limited');
  });
});
