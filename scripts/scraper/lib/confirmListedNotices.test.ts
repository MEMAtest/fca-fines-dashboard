import { expect, it, vi } from "vitest";
import type { Sql } from "postgres";
import { confirmListedNotices } from "./confirmListedNotices.js";

it("confirms each notice the regulator links once, and never a list page or a blank", async () => {
  const sql = vi.fn(async (_text: TemplateStringsArray, url: string) => [{ regulator: "AUSTRAC", raw_url: url, evidence_url: url.toLowerCase(), consecutive_failures: 4 }]);
  const save = vi.fn(async () => undefined);
  const pdf = "https://www.austrac.gov.au/sites/default/files/2025-09/Notice.pdf";
  const page = "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken/court-proceedings/tabcorp";
  const list = "https://www.austrac.gov.au/about-us/record-our-actions/enforcement-actions-taken";

  expect(await confirmListedNotices(sql as unknown as Sql, "AUSTRAC", [pdf, pdf, page, list, null], save as never)).toBe(2);
  const calls = save.mock.calls as unknown as Array<[unknown, unknown, { status: string; httpStatus: null }, { outcome: string; consecutiveFailures: number }]>;
  expect(calls.map((call) => call[2].status)).toEqual(["verified_publication", "verified_detail"]);
  expect(calls[0][3]).toMatchObject({ outcome: "success", consecutiveFailures: 0 });
});
