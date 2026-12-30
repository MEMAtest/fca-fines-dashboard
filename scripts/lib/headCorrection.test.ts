import { describe, expect, it, vi } from "vitest";
import { decideWithOneCorrection } from "./headCorrection.js";

const approved = { approved: true, gatesPass: true, blockingIssues: [] };
const refused = { approved: false, gatesPass: true, blockingIssues: ['"related to safeguarding" is not in the FCA notice'] };
const run = (decide: ReturnType<typeof vi.fn>, correct = vi.fn(async () => true)) =>
  ({ correct, result: decideWithOneCorrection({ decide: decide as never, correct, log: () => {} }) });

describe("the head editor's one correction", () => {
  it("has a slip put right and decides again", async () => {
    const decide = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce(approved);
    const { result, correct } = run(decide);
    await expect(result).resolves.toBe(approved);
    expect(correct).toHaveBeenCalledWith(refused.blockingIssues);
    expect(decide.mock.calls).toEqual([[[]], [refused.blockingIssues]]);
  });

  it("stops after one round", async () => {
    const decide = vi.fn().mockResolvedValue(refused);
    await expect(run(decide).result).resolves.toBe(refused);
    expect(decide).toHaveBeenCalledTimes(2);
  });

  it("keeps the refusal when the correction fails its own checks", async () => {
    const decide = vi.fn().mockResolvedValue(refused);
    await expect(run(decide, vi.fn(async () => false)).result).resolves.toBe(refused);
    expect(decide).toHaveBeenCalledTimes(1);
  });

  it("never corrects its way past a failed check", async () => {
    const failed = { ...refused, gatesPass: false };
    const { result, correct } = run(vi.fn().mockResolvedValue(failed));
    await expect(result).resolves.toBe(failed);
    expect(correct).not.toHaveBeenCalled();
  });
});
