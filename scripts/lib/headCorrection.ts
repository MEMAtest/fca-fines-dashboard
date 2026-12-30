/** What the head editor decided, and whether every other check had passed. */
export interface FinalDecision {
  approved: boolean;
  gatesPass: boolean;
  blockingIssues: string[];
}

/**
 * The head editor is the only one who reads the finished page as a whole, so a slip it finds has been missed by
 * everybody else. It goes back once to be put right, is checked again from the start, and the head editor decides
 * again. It never overrides a failed check, and a correction that fails its own checks leaves the refusal standing.
 */
export async function decideWithOneCorrection<D extends FinalDecision>({ decide, correct, log }: {
  decide: (corrections: string[]) => Promise<D>;
  /** Puts the article right and has it verified again; false when that did not work and the article is unchanged. */
  correct: (issues: string[]) => Promise<boolean>;
  log: (message: string) => void;
}): Promise<D> {
  const first = await decide([]);
  if (first.approved || !first.gatesPass || first.blockingIssues.length === 0) return first;
  log(`stage=head-correction start reason=${first.blockingIssues.join("; ")}`);
  const corrected = await correct(first.blockingIssues);
  log(`stage=head-correction complete corrected=${corrected}`);
  return corrected ? decide(first.blockingIssues) : first;
}
