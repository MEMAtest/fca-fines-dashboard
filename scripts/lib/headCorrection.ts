/** What the head editor decided, and whether every other check had passed. */
export interface FinalDecision {
  approved: boolean;
  gatesPass: boolean;
  blockingIssues: string[];
}

/**
 * The head editor is the only one who reads the finished page as a whole, so a slip it finds has been missed by
 * everybody else. It goes back to be put right, is checked again from the start, and the head editor decides again,
 * twice at most: a second reading often finds something the first did not. It never overrides a failed check, and a correction that fails its own checks leaves the refusal standing.
 */
export async function decideWithCorrections<D extends FinalDecision>({ decide, correct, log, rounds = 2 }: {
  decide: (corrections: string[]) => Promise<D>;
  /** Puts the article right and has it verified again; false when that did not work and the article is unchanged. */
  correct: (issues: string[]) => Promise<boolean>;
  log: (message: string) => void;
  rounds?: number;
}): Promise<D> {
  let decision = await decide([]);
  for (let round = 1; round <= rounds; round++) {
    if (decision.approved || !decision.gatesPass || decision.blockingIssues.length === 0) break;
    log(`stage=head-correction round=${round} start reason=${decision.blockingIssues.join("; ")}`);
    const corrected = await correct(decision.blockingIssues);
    log(`stage=head-correction round=${round} complete corrected=${corrected}`);
    if (!corrected) break;
    decision = await decide(decision.blockingIssues);
  }
  return decision;
}
