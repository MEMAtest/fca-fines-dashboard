import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { Answer } from "../data/ask.js";
import { NameIndex } from "../data/askNames.js";
import { understand } from "../data/askUnderstanding.js";

const fetchJSON = vi.hoisted(() => vi.fn());
vi.mock("../api.js", () => ({ fetchJSON, readJSON: fetchJSON }));
import { AskRegActions } from "./AskRegActions.js";

const names = new NameIndex([{ raw: "monzo bank limited", name: "Monzo Bank Limited", n: 1 }, { raw: "starling bank limited", name: "Starling Bank Limited", n: 1 }]);
const answer: Answer = {
  n: 1, priced: 1, total: 21091300, held: 0, regulators: [{ label: "FCA", n: 1, total: 21091300 }], years: [{ label: "2025", n: 1, total: 21091300 }], themes: [], names: [],
  largest: { day: "2025-07-08", firm: "Monzo Bank Limited", amount: 21091300, regulator: "FCA", url: null }, records: [],
};
const ROLE = "searchbox";
let reads: string[] = [];
let held: Answer = answer;
const evidence: URLSearchParams[] = [];
const group: Answer = {
  n: 5, priced: 4, total: 1000000, held: 0, repeats: 1, sharing: 2, highest: 600000, unthemed: 1, latest: "2025-07-08",
  regulators: [{ label: "SEC", n: 4, total: 400000 }, { label: "FCA", n: 1, total: 600000 }], years: [{ label: "2025", n: 3, total: 400000 }, { label: "2022", n: 2, total: 600000 }],
  themes: [{ label: "AML", n: 3, total: 900000 }], names: [{ label: "Monzo Bank Limited", n: 5, total: 1000000 }],
  largest: { day: "2022-07-08", firm: "Monzo Bank Limited", amount: 600000, regulator: "FCA", url: null },
  records: [{ id: "1", firm: "Monzo Bank Limited", day: "2025-07-08", regulator: "SEC", amount: 400000, url: "https://www.sec.gov/x", reason: "The firm failed to keep records of its customer checks for three years.", topics: ["AML"], warning: null }],
};
beforeEach(() => {
  reads = [];
  held = answer;
  evidence.length = 0;
  fetchJSON.mockReset().mockImplementation(async (url: string) => {
    const query = new URL(url, "https://example.com").searchParams;
    if (query.has("askRecords")) { evidence.push(query); return { n: 1, records: held.records.slice(0, 1) }; }
    if (!query.has("askRead")) return held;
    reads.push(query.get("ask")!);
    return understand(query.get("ask")!, new URLSearchParams(query.get("askRead")!), names, 2026);
  });
});
let address = "";
const Where = () => ((address = decodeURIComponent(useLocation().search.replaceAll("+", " "))), null);
const open = (search: string) => render(<MemoryRouter initialEntries={["/search" + search]}><AskRegActions /><Where /></MemoryRouter>);
const type = (text: string) => {
  fireEvent.change(screen.getByRole(ROLE), { target: { value: text } });
  fireEvent.submit(screen.getByRole(ROLE).closest("form")!);
};

it("answers an ordinary question in one plain sentence", async () => {
  open("?ask=1");
  type("has monzo ever been fined");
  expect(await screen.findByText("Yes. We hold 1 fine record for Monzo Bank Limited, with £21,091,300 disclosed.")).toBeTruthy();
  expect(address).toContain('"Monzo Bank Limited" fines');
});
it("asks before correcting a company name, then keeps the rest of the question", async () => {
  open("?ask=1");
  type("how much was noanza fined by the fca in 2025");
  const choice = await screen.findByRole("button", { name: /Monzo Bank Limited · 1 record/ });
  expect(address).not.toContain("Monzo");
  fireEvent.click(choice);
  await waitFor(() => expect(address).toContain('"Monzo Bank Limited" FCA fines 2025'));
});
it("keeps the last answer on screen when a follow-up is not understood", async () => {
  open("?" + new URLSearchParams({ ask: "1", q: '"Monzo Bank Limited" fines' }));
  await screen.findAllByText(/£21,091,300/);
  type("in dollars please");
  expect(await screen.findByText(/only show amounts in pounds.*last answer is still below/)).toBeTruthy();
  expect(screen.getAllByText(/£21,091,300/).length).toBeGreaterThan(0);
});
it("reads a question that arrives in a link once, whatever order it is written in", async () => {
  open("?" + new URLSearchParams({ ask: "1", q: "what has norway and denmark fined people for since 2020" }));
  await waitFor(() => expect(address).toMatch(/Denmark and Norway|Norway and Denmark/));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(reads).toHaveLength(1);
});
it("starts the server once when someone is about to ask, and not when an answer is already open", async () => {
  open("?ask=1");
  const box = screen.getByRole(ROLE);
  fireEvent.focus(box);
  fireEvent.blur(box);
  fireEvent.focus(box);
  const warming = () => fetchJSON.mock.calls.filter(([url]) => String(url).includes("askWarm=1")).length;
  expect(warming()).toBe(1);
});
it("says so when the question could not be checked", async () => {
  fetchJSON.mockRejectedValue(Error("offline"));
  open("?ask=1");
  type("has monzo been fined");
  expect(await screen.findByText(/couldn’t check that question just now/)).toBeTruthy();
  expect((screen.getByRole(ROLE) as HTMLInputElement).value).toBe("has monzo been fined");
});
it("leads with what the answer means, then the findings and the records behind them", async () => {
  held = group;
  open("?" + new URLSearchParams({ ask: "1", q: '"Monzo Bank Limited" fines' }));
  expect(await screen.findByText(/2 records share a regulator, date and amount with another, so there may be nearer 4 separate cases/)).toBeTruthy();
  expect(screen.getByText("One record is 60% of the disclosed total")).toBeTruthy();
  expect(screen.getByText("SEC accounts for 4 of the 5 records")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "See SEC records" }));
  expect(await screen.findByRole("dialog", { name: "Matching enforcement records" })).toBeTruthy();
  expect(await screen.findByText("The firm failed to keep records of its customer checks for three years.")).toBeTruthy();
  expect(evidence[0].get("askRegulator")).toBe("SEC");
  expect(evidence[0].get("ask")).toBe('"Monzo Bank Limited" fines');
});
it("opens the records behind a bar, and filters by it", async () => {
  held = group;
  open("?" + new URLSearchParams({ ask: "1", q: '"Monzo Bank Limited" fines' }));
  fireEvent.click(await screen.findByRole("button", { name: "Year" }));
  fireEvent.click(screen.getByRole("button", { name: /^2022: 2 records/ }));
  await screen.findByRole("dialog");
  expect(evidence[0].get("askOnYear")).toBe("2022");
  // A quiet year stays on the chart but has nothing to open.
  expect((screen.getByRole("button", { name: "2023: 0 records", hidden: true }) as HTMLButtonElement).disabled).toBe(true);
});
it("answers a suggested follow-up without leaving the answer", async () => {
  held = group;
  open("?" + new URLSearchParams({ ask: "1", q: '"Monzo Bank Limited" fines' }));
  const before = address;
  fireEvent.click(await screen.findByRole("button", { name: "What could compliance teams learn from these cases?" }));
  expect(await screen.findByText(/customer checks, transaction monitoring and escalation work in practice/)).toBeTruthy();
  expect(address).toBe(before);
  expect(reads).toHaveLength(0);
});
it("never labels an answer as plain English", async () => {
  held = group;
  open("?" + new URLSearchParams({ ask: "1", q: '"Monzo Bank Limited" fines' }));
  await screen.findByText("Key insights");
  expect(document.body.textContent).not.toMatch(/plain english/i);
});
it("takes a second question while the first is still being read, and never overwrites what is being typed", async () => {
  let release: (value: unknown) => void = () => undefined;
  const answers = fetchJSON.getMockImplementation()!;
  fetchJSON.mockImplementation((url: string) => (String(url).includes("askRead") && String(url).includes("slow") ? new Promise((resolve) => { release = resolve; }) : answers(url)));
  open("?ask=1");
  type("slow question");
  const box = screen.getByRole(ROLE) as HTMLInputElement;
  type("has monzo been fined");
  const reads = () => fetchJSON.mock.calls.filter(([url]) => String(url).includes("askRead")).length;
  expect(reads()).toBe(2);
  release({ error: "Old reply" });
  await Promise.resolve();
  expect(screen.queryByText("Old reply")).toBeNull();
  expect(box.value).toContain("monzo");
});
it("titles a question about the rules as one, after the page is opened again", async () => {
  open("?" + new URLSearchParams({ ask: "1", q: "UK customer due diligence fines", want: "rules" }));
  await waitFor(() => expect((screen.getByRole(ROLE) as HTMLInputElement).value).toBe("UK customer due diligence requirements"));
  expect(await screen.findByText(/United Kingdom · Customer due diligence/)).toBeTruthy();
});
