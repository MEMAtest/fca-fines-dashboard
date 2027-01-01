import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describeAction } from "../utils/siteActions.js";
import { Watchlist } from "./Watchlist.js";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
let where = { pathname: "", hash: "" };
const Where = () => { where = useLocation(); return null; };
const open = (address = "/watchlist") => render(<MemoryRouter initialEntries={[address]}><Watchlist /><Where /></MemoryRouter>);

describe("country watchlist", () => {
  it("adds pasted countries, says what it did not know, and keeps the list after the # only", () => {
    open();
    fireEvent.change(screen.getByLabelText("Paste your countries"), { target: { value: "Panama\nGB\nAtlantis" } });
    fireEvent.click(screen.getByRole("button", { name: "Add these countries" }));
    expect(where).toMatchObject({ pathname: "/watchlist", hash: "#gb-pa" });
    expect(screen.getByRole("status")).toHaveTextContent("Added 2 countries.");
    expect(screen.getByText(/Atlantis/)).toBeVisible();
    expect(screen.getByRole("row", { name: /Panama \d\.\d (Lower|Moderate|High|Very high)/ })).toBeVisible();
  });
  it("reads an uploaded file without sending it anywhere", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const { container } = open();
    const file = new File(["Customer,Country\nJordan Smith,Kuwait\nChad Ltd,FR\n"], "clients.csv", { type: "text/csv" });
    // jsdom has no File.arrayBuffer(); every browser we support does.
    file.arrayBuffer = async () => new TextEncoder().encode("Customer,Country\nJordan Smith,Kuwait\nChad Ltd,FR\n").buffer as ArrayBuffer;
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [file] } });
    await waitFor(() => expect(screen.getAllByRole("status")[0]).not.toBeEmptyDOMElement(), { timeout: 8000 });
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("Added 2 countries.");
    await waitFor(() => expect(where.hash).toBe("#fr-kw"));
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("opens the list in a link, moves the keyboard on when one is removed, and never names a country in our counts", async () => {
    open("/watchlist#gb-pa");
    const remove = screen.getByRole("button", { name: "Remove United Kingdom" });
    expect(describeAction(remove, "/watchlist")).toEqual({ kind: "button", label: "Remove a country" });
    fireEvent.click(remove);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove Panama" })).toHaveFocus());
    expect(where.hash).toBe("#pa");
  });
  it("says so when a link has a code we do not know", () => {
    open("/watchlist#zz");
    expect(screen.getByRole("alert")).toHaveTextContent("country code we do not know");
  });
});
