import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { Answer } from "../../data/ask.js";
import type { AskContext, AskRule } from "../../data/askContext.js";
import { NameIndex } from "../../data/askNames.js";
import { understand } from "../../data/askUnderstanding.js";

const fetchJSON = vi.hoisted(() => vi.fn());
vi.mock("../../api.js", () => ({ fetchJSON, readJSON: fetchJSON }));
import { AskRegActions } from "../AskRegActions.js";

const rule = (n: number): AskRule => ({ place: "GB", topic: "CDD_KYC", sectors: [], who: "banks and other regulated firms", requirement: `Identify customer number ${n}.`, rule: `Example Regulations, regulation ${n}`, url: `https://www.example.gov.uk/${n}` });
const context: AskContext = {
  places: [{ iso2: "PA", name: "Panama", href: "/countries/panama", score: 5.2, rating: "High", lists: ["EU high-risk list"], sanctions: "Panama is not under UN, UK, EU or US country sanctions.", covered: false }],
  rules: [], noRules: [],
};
const empty: Answer = { n: 0, priced: 0, total: 0, held: 0, regulators: [], years: [], themes: [], names: [], largest: null, records: [] };
let held: Answer = empty;
const asked: URLSearchParams[] = [];
beforeEach(() => {
  asked.length = 0;
  fetchJSON.mockReset().mockImplementation(async (url: string) => {
    const query = new URL(url, "https://example.com").searchParams;
    if (query.has("askRead")) return understand(query.get("ask")!, new URLSearchParams(query.get("askRead")!), new NameIndex([]), 2026);
    asked.push(query);
    return held;
  });
});
const open = (q: string) => render(<MemoryRouter initialEntries={["/search?" + new URLSearchParams({ ask: "1", q })]}><AskRegActions /></MemoryRouter>);

it("gives the country's rating where we hold no enforcement, without a misleading zero", async () => {
  held = { ...empty, context };
  open("How risky is Panama for money laundering?");
  expect(await screen.findByText("High, 5.2 out of 10")).toBeTruthy();
  expect(screen.getByText("We don’t hold enforcement records from a regulator in Panama.")).toBeTruthy();
  expect(screen.getByText("EU high-risk list")).toBeTruthy();
  expect(screen.getByRole("link", { name: "See the full Panama rating" }).getAttribute("href")).toBe("/countries/panama");
  expect(screen.queryByText("fine records")).toBeNull();
  expect(screen.queryByText(/No matching records here/)).toBeNull();
});
it("puts the rules first when they were asked for, each with its official page", async () => {
  held = { ...empty, context: { places: [], rules: Array.from({ length: 8 }, (_, n) => rule(n + 1)), noRules: [] } };
  open("What are the KYC requirements in the UK?");
  expect(await screen.findByRole("heading", { name: "What the rules require" })).toBeTruthy();
  expect(asked[0].get("askRules")).toBe("1");
  expect(screen.getByRole("link", { name: "Example Regulations, regulation 1" }).getAttribute("href")).toBe("https://www.example.gov.uk/1");
  expect(screen.queryByText("Identify customer number 8.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show 2 more" }));
  expect(screen.getByText("Identify customer number 8.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Related enforcement" })).toBeTruthy();
});
it("says so when it does not hold the rules", async () => {
  held = { ...empty, context: { places: [], rules: [], noRules: ["Brazil"] } };
  open("What are the KYC requirements in Brazil?");
  expect(await screen.findByText("We don’t hold the rules on this for Brazil yet.")).toBeTruthy();
});
it("says how many records do not give the type of firm", async () => {
  held = { ...empty, unsectored: 12 };
  open("UK payments AML fines");
  expect(await screen.findByText(/12 more records match the rest of your question but do not say what type of firm it was/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "See every type of firm" }));
  await vi.waitFor(() => expect(asked[asked.length - 1]?.get("ask")).toBe("UK AML fines"));
});
it("states what Ask covers", () => {
  open("");
  expect(screen.getByText("Evidence-backed answers incorporating country, sector, enforcement and regulatory requirements")).toBeTruthy();
});
