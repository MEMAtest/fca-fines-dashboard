import type { AskRule } from "./askContext.js";
import { RULES_APAC_CA } from "./regulatoryRules/apacCanada.js";
import { RULES_EU_CH_AE } from "./regulatoryRules/europeGulf.js";
import { RULES_GB_US } from "./regulatoryRules/ukUs.js";

/**
 * What the law or rulebook requires of firms, in our own words, each with its exact provision and official page.
 * Written from the official text, never from memory. A topic we have not read is left out, and Ask says so.
 */
export const REGULATORY_RULES: readonly AskRule[] = [...RULES_GB_US, ...RULES_EU_CH_AE, ...RULES_APAC_CA];

const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
/** The places whose rules apply in a country: its own, then those of the European Union. */
export const rulePlaces = (iso2: string) => (EU.has(iso2) ? [iso2, "EU"] : [iso2]);
