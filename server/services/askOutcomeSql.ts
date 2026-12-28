/**
 * Which records say someone was banned, or was warned or censured.
 *
 * Some regulators tag these; others only say so in the wording. A proposal, a
 * consultation or a ban on a product is not a ban on a person or a firm.
 * OJK and CNBV's LICENCE_OR_PROHIBITION tag also covers fines and suspensions,
 * so it is not used here.
 */
const wording = "concat_ws(' ',breach_type,summary)";
const TAGGED_BANS = "breach_categories ?| ARRAY['PROHIBITION','DISQUALIFICATION']";
const FROM_WORK = "from (working|performing|acting|holding|participating|carrying|engaging|re-?entering|being|managing|dealing|providing|advising|practi[sc]ing|associating|association|any|the securities|the industry|undertaking|conducting|becoming|serving)";
const BANNED = `\\y(banned|bans|debar(s|red|ment)?|disqualif(ied|ies|ication)|prohibition orders?|orders? of prohibition|(to|and) ban (him|her|them|both|mr|ms|mrs|former|a |an |the |[a-z]+ [a-z]+ from)|decision to ban|(uphold|upholds|upheld)[^.]{0,60} ban|((a|and|or|partial|full|withdrawal,?|penalty,?) )prohibition|(permanent|temporary|lifetime|life|industry|management|(one|two|three|four|five|six|seven|eight|nine|ten|[0-9]+)[- ](year|month)s?) (ban|prohibition|bar)|barred ${FROM_WORK}|prohibit(ed|ing) (him|her|them|both|mr|mrs|ms|miss|dr)|prohibit(ed|ing)( [^ .]+){0,4} ${FROM_WORK})\\y`;
const NOT_A_BAN = "\\y(propos(es|ed|al|als|ing) (to )?(a )?(ban|banning)|ban on (the )?(debt|sale|sales|marketing|short|selling|retail|crypto|cryptoassets?|products?|referral|inducements?|commissions?|promotions?|advertising)|ban incentives|bans? [^.]{0,40}adverts|banned advertising|statutorily disqualified|(that|which) prohibited|consult(ed|ation|s|ing) on)\\y";
export const BANS_SQL = `(${TAGGED_BANS} OR (regulator <> ALL(ARRAY['FDIC','FRB','BCB']) AND ${wording} ~* '(\\yban|barred|prohibit|debar|disqualif)' AND ${wording} ~* '${BANNED}' AND ${wording} !~* '${NOT_A_BAN}'))`;
/** Any word to do with bans, to avoid saying “no record mentions one” when the rule above is unsure. */
export const BAN_WORDS_SQL = `(breach_categories ?| ARRAY['PROHIBITION','DISQUALIFICATION'] OR ${wording} ~* '\\y(ban|bans|banned|barred|prohibit[a-z]*|debar[a-z]*|disqualif[a-z]*)\\y')`;

const TAGGED_WARNINGS = "breach_categories ?| ARRAY['WARNING','CENSURE','PUBLIC_CENSURE']";
const WARNED = "\\y(public(ly)? censure[ds]?|censured|reprimand(s|ed)?|(written|formal|public|official) warnings?|issued (with )?a warning)\\y";
export const WARNINGS_SQL = `(${TAGGED_WARNINGS} OR ${wording} ~* '${WARNED}')`;
export const WARNING_WORDS_SQL = `(${TAGGED_WARNINGS} OR ${wording} ~* '\\y(warn|censur|reprimand|admonish)')`;
