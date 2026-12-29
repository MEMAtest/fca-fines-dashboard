/** Reading money out of article text: "£1.2M", "EUR 375,000", "RM500,000". */

export interface MonetaryClaim {
  amount: number;
  currency: string;
}

export const CURRENCY_CODES = new Set([
  'AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CLP', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'GHS', 'HKD', 'IDR',
  'INR', 'JPY', 'KRW', 'KYD', 'MXN', 'MYR', 'NGN', 'NOK', 'NZD', 'SAR', 'SEK', 'SGD', 'TRY', 'TWD', 'USD', 'ZAR',
]);

export function extractAmounts(content: string): MonetaryClaim[] {
  const amounts: MonetaryClaim[] = [];
  // Single regex that matches £1.2M, $500K, €2.3B, £1,234,567 with optional multiplier
  const pattern = /([£$€])\s*([\d,.]+)\s*(billion|million|B|M|K|bn|mn)?\b/gi;

  let match;
  while ((match = pattern.exec(content)) !== null) {
    const raw = match[2].replace(/,/g, '');
    const multiplier = match[3]?.toLowerCase();
    let value = parseFloat(raw);

    if (multiplier) {
      if (multiplier === 'b' || multiplier === 'bn' || multiplier === 'billion') value *= 1_000_000_000;
      else if (multiplier === 'm' || multiplier === 'mn' || multiplier === 'million') value *= 1_000_000;
      else if (multiplier === 'k') value *= 1_000;
    }

    if (value > 0 && !isNaN(value)) {
      amounts.push({
        amount: value,
        currency: match[1] === '£' ? 'GBP' : match[1] === '$' ? 'USD' : 'EUR',
      });
    }
  }

  const isoPattern = /\b([A-Z]{3})\s+([\d,.]+)\s*(billion|million|B|M|K|bn|mn)?\b/g;
  while ((match = isoPattern.exec(content)) !== null) {
    const raw = match[2].replace(/,/g, '');
    const multiplier = match[3]?.toLowerCase();
    let value = parseFloat(raw);
    if (multiplier === 'b' || multiplier === 'bn' || multiplier === 'billion') value *= 1_000_000_000;
    else if (multiplier === 'm' || multiplier === 'mn' || multiplier === 'million') value *= 1_000_000;
    else if (multiplier === 'k') value *= 1_000;
    if (value > 0 && !isNaN(value) && CURRENCY_CODES.has(match[1])) {
      amounts.push({ amount: value, currency: match[1] });
    }
  }

  // Malaysian notices write the ringgit as "RM500,000".
  for (const ringgit of content.matchAll(/\bRM\s?(\d[\d,]*(?:\.\d+)?)\s*(billion|million|bn|mn|m)?\b/gi)) {
    const unit = ringgit[2]?.toLowerCase();
    const value = parseFloat(ringgit[1].replace(/,/g, '')) * (unit ? (unit.startsWith('b') ? 1_000_000_000 : 1_000_000) : 1);
    if (value > 0) amounts.push({ amount: value, currency: 'MYR' });
  }

  return [...new Map(amounts.map((claim) => [`${claim.currency}:${claim.amount}`, claim])).values()];
}
