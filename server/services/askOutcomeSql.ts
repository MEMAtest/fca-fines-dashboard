/**
 * Which records say someone was banned, or was warned or censured.
 *
 * Some regulators tag these; others only say so in the wording. A proposal, a
 * consultation or a ban on a product is not a ban on a person or a firm.
 */
const wording = "concat_ws(' ',breach_type,summary)";
const TAGGED_BANS = "breach_categories ?| ARRAY['PROHIBITION','DISQUALIFICATION','LICENCE_OR_PROHIBITION']";
const BANNED = "\\y(banned|bans|debar(s|red|ment)?|disqualif(ied|ies|ication)|prohibition orders?|orders? of prohibition|(to|and) ban (him|her|them|both|mr|ms|mrs|former|a |an |the |[A-Z][a-z]+ [A-Z][a-z]+)|(uphold|upholds|upheld)[^.]{0,60} ban|(a|and|or|partial|withdrawal,?|penalty,?) prohibition|prohibit(ed|s|ing) (him|her|them|from (working|performing|acting|holding|participating|carrying|re-?entering)))\\y";
const NOT_A_BAN = "\\y(propos(es|ed|al|als|ing) (to )?(a )?(ban|banning)|ban on [a-z]+|ban incentives|consult(ed|ation|s|ing) on)\\y";
export const BANS_SQL = `(${TAGGED_BANS} OR (regulator <> ALL(ARRAY['FDIC','FRB','BCB']) AND ${wording} ~* '${BANNED}' AND ${wording} !~* '${NOT_A_BAN}'))`;

const TAGGED_WARNINGS = "breach_categories ?| ARRAY['WARNING','CENSURE','PUBLIC_CENSURE']";
const WARNED = "\\y(public(ly)? censure[ds]?|censured|reprimand(s|ed)?|(written|formal|public|official) warnings?|issued (with )?a warning)\\y";
export const WARNINGS_SQL = `(${TAGGED_WARNINGS} OR ${wording} ~* '${WARNED}')`;
