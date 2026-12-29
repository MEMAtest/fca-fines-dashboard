import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadVerifiedFile } from './protectVerifiedAmounts.js';

let notices: Set<string> | null = null;

/** Addresses of the AMF decisions read by hand: split into one row per party, or hidden as a second copy. */
export function amfNoticesSplitByHand(): Set<string> {
  if (!notices) {
    const self = import.meta.url.startsWith('file:') ? fileURLToPath(import.meta.url) : import.meta.url;
    const data = JSON.parse(readFileSync(join(dirname(self), '../../corrections/data/amfRespondentSplits.json'), 'utf8')) as { splits: Array<{ noticeUrl: string }> };
    const hidden = loadVerifiedFile().suppressions.map((s) => s.stableUrl ?? '').filter((url) => url.includes('amf-france.org'));
    notices = new Set([...data.splits.map((split) => split.noticeUrl), ...hidden].map((url) => url.toLowerCase()));
  }
  return notices;
}
