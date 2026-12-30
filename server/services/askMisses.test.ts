import { readFileSync } from "node:fs";
import { expect, it, vi, type Mock } from "vitest";
import { NameIndex } from "../../src/data/askNames.js";
import { understand } from "../../src/data/askUnderstanding.js";
import type { SqlClient } from "../db.js";
import { ASK_MISS_DAYS, deleteOldMisses, isVisitor, judge, queueWeeklyReport, recordAsk, withoutContacts } from "./askMisses.js";

const names = new NameIndex([{ name: "Barclays Bank Plc", n: 12 }, { name: "KPMG LLP", n: 20 }] as never);
const read = (question: string) => understand(question, new URLSearchParams(), names, 2026);
const now = new Date("2026-12-30T10:00:00Z");
const database = (reply: (text: string) => unknown[] = () => []) => vi.fn(async (text: string, _params?: unknown[]) => reply(text)) as unknown as Mock & SqlClient;

it.each([
  ["FCA fines last year", "answered"],
  ["has Barclays been fined", "answered"],
  ["law firms fined in the UK", "answered"],
  ["FCA fines by month", "partly"],
  ["average FCA fine", "partly"],
  ["fines on individuals by the FCA", "partly"],
  ["who has never been fined", "not_answered"],
  ["has Zzqwx Holdings been fined", "not_answered"],
])("judges “%s” as %s", (question, outcome) => expect(judge(read(question)).outcome).toBe(outcome));

it("asking which name is meant is not a miss", () => expect(judge({ error: "Which one?", choices: [{ label: "A", n: 1, next: "q=a" }] as never }).outcome).toBe("choice"));

it.each([
  ["has jo.bloggs@example.com been fined", "has [email] been fined"],
  ["call me on 020 7946 0018 about barclays", "call me on [number] about barclays"],
  ["+44 (0)7700 900123 fined?", "[number] fined?"],
  ["account 12345678 at lloyds", "account [number] at lloyds"],
  ["see https://example.com/a?token=1 for this", "see [link] for this"],
  ["QQ 12 34 56 C fined", "[number] fined"],
])("takes contact details out of “%s”", (typed, kept) => expect(withoutContacts(typed)).toBe(kept));

it.each(["fines over £10,000,000 in 2024", "fines 2019 2020 2021 2022", "fines 2019-2024", "AML fines over $1 000 000"])("leaves “%s” alone", (typed) => expect(withoutContacts(typed)).toBe(typed));

it("counts an answered question without keeping its words", async () => {
  const sql = database();
  await recordAsk(sql, "FCA fines last year", read("FCA fines last year"), now);
  expect(sql.mock.calls).toHaveLength(1);
  expect(sql.mock.calls[0][1]).toEqual(["2026-12-30", "answered"]);
});

it("keeps a missed question with the day and the reason, and nothing about who asked", async () => {
  const sql = database(), asked = "has jo.bloggs@example.com or Zzqwx Holdings been fined";
  await recordAsk(sql, asked, { error: `I can’t find “${asked}” on our records.` }, now);
  const [text, params] = sql.mock.calls[1];
  expect(text).toContain("(asked_on, question, outcome, why)");
  expect(params.slice(0, 3)).toEqual(["2026-12-30", "has [email] or Zzqwx Holdings been fined", "not_answered"]);
  expect(JSON.stringify(params)).not.toContain("example.com");
});

it("our own checks and robots are left out", () => {
  expect(isVisitor({ "user-agent": "Mozilla/5.0 RegActionsMonitor/1.0" })).toBe(false);
  expect(isVisitor({ "user-agent": "Mozilla/5.0 HeadlessChrome/140" })).toBe(false);
  expect(isVisitor({ "user-agent": "Mozilla/5.0 (iPhone) Safari/604.1" })).toBe(true);
});

it("deletes on the day the site promises", async () => {
  const sql = database();
  await deleteOldMisses(sql, now);
  expect(sql.mock.calls[0][1]).toEqual(["2026-12-30", ASK_MISS_DAYS]);
  for (const page of ["src/pages/Privacy.tsx", "src/components/AskRegActions.tsx"]) expect(readFileSync(page, "utf8")).toContain(`${ASK_MISS_DAYS} days`);
});

it("the weekly email holds totals and never a question", async () => {
  const sql = database((text) => (text.includes("ask_daily_counts") ? [{ outcome: "answered", n: 5 }, { outcome: "not_answered", n: 1 }] : text.includes("ask_misses") ? [{ question: "secret question", outcome: "not_answered", why: "x", times: 1, last_asked: "2026-12-29" }] : [{ id: 1 }]));
  expect(await queueWeeklyReport(sql, "ops@example.com", now)).toBe(true);
  const queued = JSON.stringify(sql.mock.calls.slice(-1)[0][1]);
  expect(queued).toContain("Ask: 6 questions this week");
  expect(queued).not.toContain("secret question");
  expect(await queueWeeklyReport(database(), "ops@example.com", now)).toBe(false);
});
