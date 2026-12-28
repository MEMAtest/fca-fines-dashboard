import type { Outcome } from "../../src/data/askOutcomes.js";

/**
 * Which records say someone was banned, suspended, warned, convicted or lost a licence.
 *
 * Some regulators tag these; others only say so in the wording. A proposal, a
 * consultation or a ban on a product is not a ban on a person or a firm.
 * OJK and CNBV's LICENCE_OR_PROHIBITION tag also covers fines and suspensions,
 * so it is not used here.
 */
const wording = "concat_ws(' ',breach_type,summary)";
const TAGGED_BANS = "breach_categories ?| ARRAY['PROHIBITION','DISQUALIFICATION']";
const FROM_WORK = "from (working|performing|acting|holding|participating|carrying|engaging|re-?entering|being|managing|dealing|providing|advising|practi[sc]ing|associating|association|any|the securities|the industry|undertaking|conducting|becoming|serving)";
const BANNED = `\\y(banned|bans|debar(s|red|ment)?|disqualif(ied|ies|ication)|prohibition orders?|orders? of prohibition|(to|and) ban (him|her|them|both|mr|ms|mrs|former|a |an |the |[a-z]+ [a-z]+ from)|decision to ban|(uphold|upholds|upheld)[^.]{0,60} ban|((a|and|or|partial|full|withdrawal,?|penalty,?) )prohibition|(permanent|temporary|lifetime|life|industry|management|(one|two|three|four|five|six|seven|eight|nine|ten|[0-9]+)[- ](year|month)s?) (ban|prohibition|bar)|: prohibition|barred ${FROM_WORK}|prohibit(ed|ing) (him|her|them|both|mr|mrs|ms|miss|dr)|prohibit(ed|ing)( [^ .]+){0,4} ${FROM_WORK})\\y`;
const NOT_A_BAN = "\\y(propos(es|ed|al|als|ing) (to )?(a )?(ban|banning)|ban on (the )?(debt|sale|sales|marketing|short|selling|retail|crypto|cryptoassets?|products?|referral|inducements?|commissions?|promotions?|advertising)|ban incentives|bans? [^.]{0,40}adverts|banned advertising|statutorily disqualified|(that|which) prohibited|consult(ed|ation|s|ing) on)\\y";
export const BANS_SQL = `(${TAGGED_BANS} OR (regulator <> ALL(ARRAY['FDIC','FRB','BCB']) AND ${wording} ~* '(\\yban|barred|prohibit|debar|disqualif)' AND ${wording} ~* '${BANNED}' AND ${wording} !~* '${NOT_A_BAN}'))`;
/** Any word to do with bans, to avoid saying “no record mentions one” when the rule above is unsure. */
export const BAN_WORDS_SQL = `(breach_categories ?| ARRAY['PROHIBITION','DISQUALIFICATION'] OR ${wording} ~* '\\y(ban|bans|banned|barred|prohibit[a-z]*|debar[a-z]*|disqualif[a-z]*)\\y')`;

const TAGGED_WARNINGS = "breach_categories ?| ARRAY['WARNING','CENSURE','PUBLIC_CENSURE']";
const WARNED = "\\y(public(ly)? censure[ds]?|censured|reprimand(s|ed)?|(written|formal|public|official) warnings?|issued (with )?a warning)\\y";
export const WARNINGS_SQL = `(${TAGGED_WARNINGS} OR ${wording} ~* '${WARNED}')`;
export const WARNING_WORDS_SQL = `(${TAGGED_WARNINGS} OR ${wording} ~* '\\y(warn|censur|reprimand|admonish)')`;

// A suspended fine is one that need not be paid yet: nobody was suspended. Nor is a halt in share trading.
const SUSPENDED = "\\y(suspends|with a suspension|suspended (for|from|in all|in any|until|pending|indefinitely|mr|mrs|ms|miss|dr|him|her)|(has|have|had|is|was|were|been) suspended|suspension orders?|temporary suspension|(business|licen[cs]e|registration|partial|full|total) suspension|suspension (from|of|for|and)|fined [^.]{0,40}suspended|suspended the [^.]{0,90}(licen[cs]e|authori[sz]ation|registration of|membership|permission)|(licen[cs]e|authori[sz]ation|membership|permission)s? [^.]{0,40}suspended)\\y";
const NOT_SUSPENDED = "(penalt(y|ies)|fines?|amount|which|sanctions?|[0-9][0-9 .,]*( million| billion)?\\)?) (of [^.;]{0,30} )?((is|was|are|were|be) )?(wholly |partly |conditionally )?suspended|trading suspensions?( orders?)?|suspended (on|subject to)|suspend(ed|s) (the )?(registration statements?|trading|dealings?)|suspended (prison )?sentence|suspension of (the )?(trading|dealings?)";
const suspendedWords = `regexp_replace(${wording},'${NOT_SUSPENDED}',' ','gi')`;
export const SUSPENSIONS_SQL = `(regulator<>'BCB' AND ${wording} ~* 'suspen' AND ${suspendedWords} ~* '${SUSPENDED}')`;
export const SUSPENSION_WORDS_SQL = `(regulator<>'BCB' AND ${wording} ~* 'suspen' AND ${suspendedWords} ~* '\\ysuspen(d|ds|ded|sion|sions)\\y')`;

const PERMIT = "(licen[cs]es?|authori[sz]ations?|registrations?|permissions?|recognition|membership)";
const REMOVED = "(revok(e|ed|es|ing)|revocation|withdr(aw|aws|awn|ew|awal|awing)|cancel(led|ed|s|lation|ling)?)";
const TAGGED_LICENCES = "breach_categories ?| ARRAY['LICENCE_REVOCATION','LICENCE_CESSATION']";
const LICENCE = `\\y${REMOVED}\\y[^.]{0,70}\\y${PERMIT}\\y|\\y${PERMIT}\\y[^.]{0,40}\\y${REMOVED}\\y|expelled from [a-z]+ membership`;
const NOT_LICENCE = "(propos(es|ed|al|ing) to|possible|intention to|considering) (the )?(revo[kc]|withdraw|cancel)|withdr(ew|awn|awal of|aw) (its |their |his |her |the |an |any )?(appl|appeal|reference)|(registration|authori[sz]ation) of [^.]{0,40}securities|registration statement";
export const LICENCES_SQL = `(${TAGGED_LICENCES} OR (${wording} ~* '(revo[kc]|withdr|cancel|expelled)' AND ${wording} ~* '${LICENCE}' AND ${wording} !~* '${NOT_LICENCE}'))`;
export const LICENCE_WORDS_SQL = `(${TAGGED_LICENCES} OR (${wording} ~* '(revo[kc]|withdr|cancel|expelled)' AND ${wording} ~* '${LICENCE}'))`;

// Some notices quote the longest sentence the law allows. That is not a sentence anyone was given.
const CONVICTED = "\\y(convicted|convicts|(criminal|his|her|their|its|the) convictions?|conviction (for|of|on)|(pleaded|pled|pleads|plead|found) guilty|guilty pleas?|(was|were|been|has|today|court) sentenced|sentenced (to|mr|mrs|ms|miss)|jailed|imprisoned for|sentence of imprisonment)\\y";
const NOT_CONVICTED = "statutory penalt|penalties: for corporations|criminal convictions? (data|check|record)|acquitted|not guilty";
// "Twice-convicted fraudster" is about an earlier case, and often about only one of the people named.
const earlierCase = `regexp_replace(${wording},'(twice-|previously |once-)?convicted (fraudster|felon|swindler|con man)s?',' ','gi')`;
export const CONVICTIONS_SQL = `(${wording} ~* '(convict|guilty|sentence|jail|prison)' AND ${earlierCase} ~* '${CONVICTED}' AND ${wording} !~* '${NOT_CONVICTED}')`;
export const CONVICTION_WORDS_SQL = `(${wording} ~* '\\y(convict(ed|s|ion|ions)|guilty|jailed|imprison(ed|ment)|prison)\\y' AND ${wording} !~* 'statutory penalt|penalties: for corporations')`;

// One Korean notice lists what happened to a firm and to each of its agents, without saying whose outcome is whose.
const sure = (rule: string) => `(regulator<>'FSS' AND ${rule})`;
/** For each outcome, the rule that is sure and the wider one that is not. */
export const OUTCOME_SQL: Record<Outcome, { sure: string; words: string }> = {
  bans: { sure: sure(BANS_SQL), words: BAN_WORDS_SQL },
  suspensions: { sure: sure(SUSPENSIONS_SQL), words: SUSPENSION_WORDS_SQL },
  licences: { sure: sure(LICENCES_SQL), words: LICENCE_WORDS_SQL },
  convictions: { sure: sure(CONVICTIONS_SQL), words: CONVICTION_WORDS_SQL },
  warnings: { sure: sure(WARNINGS_SQL), words: WARNING_WORDS_SQL },
};
