import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/country-risk-source-assurance.yml", "utf8");

describe("FATF source-assurance workflow", () => {
  it("keeps drift and source unavailability as distinct verifier outcomes", () => {
    expect(workflow).toContain("1) outcome=drift");
    expect(workflow).toContain("2) outcome=unavailable");
    expect(workflow).toContain("3) outcome=error");
    expect(workflow).toContain("if: steps.fatf_lists.outputs.outcome == 'unavailable'");
    expect(workflow).not.toContain("if: steps.fatf_lists.outcome == 'failure'");
  });

  it("persists every verification attempt and blocks drift promotion", () => {
    expect(workflow).toContain("npm run country-risk:persist-fatf-attempt");
    expect(workflow).toContain("name: Persist the FATF verification attempt\n        if: always()");
    expect(workflow).toContain("steps.fatf_lists.outputs.outcome == 'drift'");
    expect(workflow).toContain("Block promotion when FATF drift or an unexpected verifier error is detected");
  });

  it("avoids concurrent database writers in weekly and all-lanes runs", () => {
    expect(workflow).toContain("group: country-risk-source-assurance-writers");
    expect(workflow).toContain("cancel-in-progress: false");
    expect(workflow).toContain("queue: max");
    expect(workflow).toContain(
      "if: (github.event_name == 'schedule' && github.event.schedule == '17 5 * * *') || inputs.lane == 'daily'",
    );
    expect(workflow).toContain("needs: sanctions-weekly-fragile-evidence");
    expect(workflow).toContain(
      "if: always() && ((github.event_name == 'schedule' && github.event.schedule == '31 7 1 * *') || inputs.lane == 'monthly' || inputs.lane == 'all')",
    );
    expect(workflow).toMatch(/source-health:\n    name: Country risk source health and alerting\n    if: always\(\)/);
  });

  it("publishes only the sanctions record from the weekly update", () => {
    // The weekly build rewrites article and chart figures from the database. No test in that lane reads them, so
    // they must not reach main through it. A wrong path here would publish nothing and raise no alert.
    const step = workflow.slice(workflow.indexOf("branch: automation/country-risk-snapshot"), workflow.indexOf("title: \"data(country-risk): promote official-source snapshot\""));
    const paths = /add-paths: \|\n((?: {12}\S+\n)+)/.exec(step)?.[1].trim().split(/\s+/);
    expect(paths).toEqual(["src/data/sanctionsApprovedData.ts", "src/data/euSanctionsRegimeData.ts"]);
    for (const path of paths!) expect(existsSync(path), path).toBe(true);
  });

  it("warns about end dates in the sanctions record without failing the weekly run", () => {
    const job = workflow.slice(workflow.indexOf("\n  end-dates-weekly:"), workflow.indexOf("\n  fatf-weekly-fragile:"));
    // It reads the record the weekly promotion has just published, and can be run by itself.
    expect(job).toContain("needs: sanctions-weekly-fragile-evidence");
    expect(job).toContain("inputs.lane == 'weekly' || inputs.lane == 'all' || inputs.lane == 'end-dates')");
    expect(job).toContain("ref: main");
    expect(job).toMatch(/id: end_dates\n        continue-on-error: true/);
    expect(job).toContain("run: npm run country-risk:check-end-dates");
    expect(job).toContain("if: steps.end_dates.outcome == 'failure'");
    expect(job).toContain("if: steps.end_dates.outcome == 'success'");
    expect(job).toContain("state: 'closed'");
    expect(job).not.toContain("exit 1");
    // An edited issue notifies nobody, so a list that has changed is also posted as a comment.
    const open = job.slice(job.indexOf("name: Open or update the end-dates issue"), job.indexOf("name: Close the end-dates issue when none is left"));
    expect(open).toContain("const changed = listed(existing.body) !== listed(body);");
    expect(open).toMatch(/if \(changed\) \{\n\s+await github\.rest\.issues\.createComment/);
    // A check that could not run still opens the issue, and never reads as "none left".
    expect(open).toContain("The weekly check of end dates in the sanctions record could not run.");
  });

  it("closes the weekly sanctions promotion alert after a recovered run", () => {
    const artifact = workflow.indexOf("name: sanctions-legal-evidence-review");
    const openAlert = workflow.indexOf("name: Open or update the sanctions promotion alert");
    const closeAlert = workflow.indexOf("name: Close a resolved sanctions promotion alert");
    expect(artifact).toBeGreaterThan(-1);
    expect(openAlert).toBeGreaterThan(artifact);
    expect(closeAlert).toBeGreaterThan(openAlert);
    expect(workflow).toContain("name: Close a resolved sanctions promotion alert\n        if: success()");
    expect(workflow).toContain("Weekly sanctions promotion recovered in workflow run");
    expect(workflow).toContain("state: 'closed'");
    expect(workflow).toContain("country-risk-sanctions-promotion");
    expect(workflow).toContain("country-risk-weekly-sanctions-promotion-alert");
    expect(workflow).toContain("!issue.pull_request");
  });
});
