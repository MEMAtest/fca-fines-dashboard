/**
 * The written country analysis describes governance, corruption and listings. It must
 * not say how risky the country is overall: the score says that, and it moves.
 */
export const splitSentences = (text: string) => text.split(/(?<=[a-z)%\d]\.)\s+(?=[A-Z])/);

export const OVERALL_CLAIM =
  /\b(very[- ]high|high|moderate|low|lower|elevated|(?:high|low)est)[- ]risk (picture|profile|jurisdictions?|classification|standing|assessment|characterisation|environment|status|band|territory|countr(?:y|ies)(?! exposure))\b(?<!neighbouring high-risk jurisdictions)|\b(primary|main|principal|key|dominant)( risk)? drivers?\b/i;
