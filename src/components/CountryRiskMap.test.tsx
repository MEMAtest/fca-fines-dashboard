import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CountryRiskMap } from "./CountryRiskMap.js";
import { buildCountryIndex } from "../data/countryView.js";
import { countryRiskV3BandLabel } from "../data/countryRiskV3Presentation.js";
import { SMALL_PLACE_COORDS } from "../data/smallPlaceCoords.js";
import { buildLayer, membersOf } from "../pages/countries/mapLayers.js";
import { BAND_COLOUR } from "./mapShared.js";
import { WORLD_MAP_CENTRE } from "./worldShapes.js";

// The map only renders its zoom controls once it has (a) a measured width and
// (b) the vendored topology. jsdom reports clientWidth === 0, so we force a real
// width and serve the actual /world-countries-110m.json through a mocked fetch.
const __dirname = dirname(fileURLToPath(import.meta.url));
const topology = JSON.parse(
  readFileSync(resolve(__dirname, "../../public/world-countries-110m.json"), "utf8"),
);

function renderMap(props: Parameters<typeof CountryRiskMap>[0] = {}) {
  return render(
    <MemoryRouter>
      <CountryRiskMap {...props} />
    </MemoryRouter>,
  );
}

beforeAll(() => {
  // A non-zero measured width so the SVG (and controls) mount.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return 800;
    },
  });
  // jsdom reports an all-zero getBoundingClientRect, which makes the wheel
  // handler bail before zooming (rect.width guard). Give it real geometry.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    width: 800,
    height: 450,
    left: 0,
    top: 0,
    right: 800,
    bottom: 450,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => topology,
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CountryRiskMap coverage", () => {
  it("finds islands and mainland countries without leaving the map, respecting filters", async () => {
    const onSelect = vi.fn();
    const { container, rerender } = renderMap({ selectedIso2: "SG", onSelect });
    const finder = await screen.findByRole("combobox", { name: "Find on map" });
    expect(finder.querySelectorAll(":scope > option:not(:disabled)")).toHaveLength(218);
    expect(container.querySelector(".cx-map__pin")?.textContent).toContain("Singapore · ");
    expect(screen.getByText("Lower 0–3.7")).toBeInTheDocument();
    expect(screen.getByText("Moderate 3.8–4.9")).toBeInTheDocument();
    expect(screen.getByText(/Provisional scores of 3.7 or less stay Moderate/)).toBeInTheDocument();
    fireEvent.change(finder, { target: { value: "MU" } });
    expect(onSelect).toHaveBeenCalledWith("MU");
    fireEvent.click(screen.getByRole("button", { name: "Show Germany on map" }));
    expect(onSelect).toHaveBeenLastCalledWith("DE");
    rerender(<MemoryRouter><CountryRiskMap selectedIso2="DE" onSelect={onSelect} dimUnmatched={(iso) => iso !== "DE"} /></MemoryRouter>);
    expect(finder.querySelectorAll(":scope > option:not(:disabled)")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show Singapore on map" })).toBeNull();
    expect(container.querySelector(".cx-map__pin")?.textContent).toContain("Germany · ");
  });

  it("draws each of the 218 published ratings exactly once with its actual band and score", async () => {
    const { container } = renderMap();
    await screen.findByRole("button", { name: /zoom in/i });
    const index = buildCountryIndex();
    const marks = [...container.querySelectorAll<SVGElement>("[data-iso2]")];
    expect(index).toHaveLength(218);
    expect(marks.map((mark) => mark.dataset.iso2).sort()).toEqual(index.map(({ country }) => country.iso2).sort());
    expect(container.querySelectorAll("circle[data-iso2]")).toHaveLength(50);
    const provisional = index.filter(entry => entry.status === "provisional" && entry.score !== null && entry.score <= 3.7);
    expect(provisional.map(entry => entry.country.iso2).sort()).toEqual(["AS", "FM", "GG", "GU", "KI", "TV", "VI"]);
    expect(index.some(entry => entry.status === "complete" && entry.score === 3.7)).toBe(true);
    for (const { country, status } of index.filter(entry => entry.score !== null && entry.score <= 3.7)) {
      const mark = marks.find((item) => item.dataset.iso2 === country.iso2)!;
      expect(mark.getAttribute("fill")).toBe(status === "complete" ? BAND_COLOUR.low : BAND_COLOUR.moderate);
    }
    for (const { country, score, band } of index) {
      const mark = marks.find((item) => item.dataset.iso2 === country.iso2)!;
      expect(mark.tagName).toBe(SMALL_PLACE_COORDS[country.iso2] ? "circle" : "path");
      expect(mark.getAttribute("fill")).toBe(BAND_COLOUR[band!]);
      expect(mark.querySelector("title")?.textContent).toContain(`${score!.toFixed(1)}/10 (${countryRiskV3BandLabel(band!)})`);
    }
  });

  it("keeps the official list colours and only adds dots for listed places on that layer", async () => {
    const layer = buildLayer("tax", buildCountryIndex())!;
    const { container } = renderMap({ layer });
    await screen.findByRole("button", { name: /zoom in/i });
    expect(screen.queryByRole("combobox", { name: "Find on map" })).toBeNull();
    expect(container.querySelector(".cx-map__pin, .cx-map__note")).toBeNull();
    const members = membersOf(layer);
    expect(container.querySelectorAll("circle[data-iso2]")).toHaveLength(members.filter(({ code }) => SMALL_PLACE_COORDS[code]).length);
    for (const { code, group } of members) {
      const marks = container.querySelectorAll(`[data-iso2="${code}"]`);
      expect(marks).toHaveLength(1);
      expect(marks[0]).toHaveAttribute("fill", group.colour);
      expect(marks[0].querySelector("title")?.textContent).toContain(`: ${group.label}`);
    }
  });

  it("lets points use the same selection, tooltip, filters and keyboard controls as outlines", async () => {
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect, selectedIso2: "JE", dimUnmatched: (code) => !["JE", "SG", "GB"].includes(code) });
    await screen.findByRole("button", { name: /zoom in/i });
    const jersey = container.querySelector<SVGElement>('[data-iso2="JE"]')!;
    const singapore = container.querySelector<SVGElement>('[data-iso2="SG"]')!;
    expect(container.querySelector('[data-iso2="GG"]')).toHaveClass("cx-map__country--dim");
    expect(jersey).toHaveAttribute("aria-pressed", "true");
    expect(jersey).toHaveAttribute("tabindex", "0");
    expect(container.querySelectorAll('[data-iso2][tabindex="0"]')).toHaveLength(1);
    fireEvent.pointerEnter(singapore, { pointerType: "mouse" });
    const entry = buildCountryIndex().find(({ country }) => country.iso2 === "SG")!;
    expect(screen.getByRole("tooltip")).toHaveTextContent(`Singapore${entry.score!.toFixed(1)}`);
    fireEvent.click(singapore);
    expect(onSelect).toHaveBeenCalledWith("SG");
    act(() => jersey.focus());
    fireEvent.keyDown(jersey, { key: " " });
    expect(onSelect).toHaveBeenCalledWith("JE");
    fireEvent.keyDown(jersey, { key: "ArrowRight" });
    expect(singapore).toHaveFocus();
    fireEvent.keyDown(singapore, { key: "ArrowDown" });
    const uk = container.querySelector('[data-iso2="GB"]')!;
    expect(uk).toHaveFocus();
    fireEvent.keyDown(uk, { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith("GB");
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it("opens a small jurisdiction's report from the overview map", async () => {
    function CurrentPath() {
      return <output>{useLocation().pathname}</output>;
    }
    render(<MemoryRouter><CountryRiskMap /><CurrentPath /></MemoryRouter>);
    fireEvent.keyDown(await screen.findByRole("link", { name: /^Bermuda —/ }), { key: "Enter" });
    expect(screen.getByText("/countries/bermuda")).toBeInTheDocument();
  });

  it.each([258, 320, 800])("keeps adjacent dots individually clickable before and after zoom at %ipx", async (width) => {
    const measure = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    const { container } = renderMap();
    measure.mockRestore();
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });
    const controls = screen.getByRole("group", { name: /map zoom controls/i });
    expect(controls.classList.contains("cx-mapzoom--row")).toBe(width < 480);
    const dot = container.querySelector('[data-iso2="CK"]')!;
    fireEvent.pointerEnter(dot, { pointerType: "touch" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerMove(dot, { pointerType: "mouse", clientX: width / 2, clientY: 20 });
    const { left, width: popupWidth } = screen.getByRole("tooltip").style;
    expect(parseFloat(left)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(left) + parseFloat(popupWidth)).toBeLessThanOrEqual(width);
    const check = () => {
      const dots = [...container.querySelectorAll("circle[data-iso2]")].map((dot) => ({
        x: Number(dot.getAttribute("cx")), y: Number(dot.getAttribute("cy")), r: Number(dot.getAttribute("r")),
      }));
      expect(dots).toHaveLength(50);
      for (const [i, a] of dots.entries()) {
        expect(a.x >= a.r && a.x <= width - a.r && a.y >= a.r && a.y <= width / 2 - a.r).toBe(true);
        for (const b of dots.slice(0, i)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
        }
      }
      return dots[0].r;
    };
    const before = check();
    fireEvent.click(zoomIn);
    expect(check()).toBeLessThan(before);
  });

  it("accepts finger jitter on a tap, rejects a delayed click after panning and accepts the next tap", async () => {
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect });
    fireEvent.click(await screen.findByRole("button", { name: /zoom in/i }));
    const point = container.querySelector('[data-iso2="SG"]')!;
    const group = container.querySelector(".cx-map__svg g")!;
    const before = group.getAttribute("transform");
    const gesture = (dx: number) => {
      const touch = { button: 0, pointerType: "touch", pointerId: 7, clientX: 400, clientY: 200 };
      fireEvent.pointerDown(point, touch);
      fireEvent.pointerMove(window, { ...touch, clientX: 400 + dx });
      fireEvent.pointerUp(window, { ...touch, clientX: 400 + dx });
    };
    gesture(5);
    fireEvent.click(point);
    expect(group.getAttribute("transform")).toBe(before);
    expect(onSelect).toHaveBeenCalledWith("SG");
    gesture(40);
    expect(group.getAttribute("transform")).not.toBe(before);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(point);
    expect(onSelect).toHaveBeenCalledTimes(1);
    gesture(0);
    fireEvent.click(point);
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});

describe("where the map's edge falls", () => {
  const edge = WORLD_MAP_CENTRE - 180;
  /** How far east of the map's left edge a longitude is, 0 to 360. */
  const fromEdge = (lng: number) => (((lng - edge) % 360) + 360) % 360;

  it("cuts no country in two", () => {
    const { arcs, transform, objects } = topology as {
      arcs: number[][][];
      transform: { scale: [number, number]; translate: [number, number] };
      objects: { countries: { geometries: Array<{ type: string; arcs: unknown; properties: { name: string } }> } };
    };
    // Longitudes along each shared border line, decoded from the file's own steps.
    const lines = arcs.map((arc) => {
      let x = 0;
      return arc.map(([dx]) => (x += dx) * transform.scale[0] + transform.translate[0]);
    });
    const cut = objects.countries.geometries.filter((shape) => shape.properties.name !== "Antarctica").filter((shape) =>
      (shape.arcs as number[][]).flat(3).some((index) => {
        const line = lines[index < 0 ? ~index : index];
        return line.some((lng, i) => i > 0 && Math.abs(fromEdge(lng) - fromEdge(line[i - 1])) > 180);
      }));
    expect(cut.map((shape) => shape.properties.name)).toEqual([]);
  });

  it("keeps the Pacific islands on one side", async () => {
    const pacific = ["WS", "TO", "NU", "AS", "TV", "KI", "FM", "MH", "NR", "PW", "GU"];
    for (const code of pacific) expect(fromEdge(SMALL_PLACE_COORDS[code].lng), code).toBeGreaterThan(300);
    const { container } = renderMap();
    await screen.findByRole("button", { name: /zoom in/i });
    for (const code of pacific) {
      const dot = container.querySelector(`circle[data-iso2="${code}"]`);
      expect(Number(dot?.getAttribute("cx")), code).toBeGreaterThan(800 * 0.8);
      expect(Number(dot?.getAttribute("cx")), code).toBeLessThanOrEqual(800);
    }
    // Whole again: neither has a piece at the other edge of the map.
    for (const code of ["RU", "FJ"]) {
      const outline = container.querySelector(`path[data-iso2="${code}"]`)?.getAttribute("d") ?? "";
      const xs = [...outline.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((match) => Number(match[1]));
      expect(xs.length, code).toBeGreaterThan(3);
      expect(Math.min(...xs), code).toBeGreaterThan(800 * 0.4);
    }
  });
});

describe("CountryRiskMap zoom controls", () => {
  it("uses the published V4 score and band for map titles", async () => {
    const { container } = renderMap();
    await screen.findByRole("button", { name: /zoom in/i });
    await waitFor(() => {
      const titles = [...container.querySelectorAll("title")].map((title) => title.textContent);
      expect(titles).toContain("Iraq — 5.7/10 (High)");
    });
  });

  it("renders the +/-/reset controls with accessible labels", async () => {
    renderMap();
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });
    expect(zoomIn).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /zoom out/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reset map to world view/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /map zoom controls/i })).toBeInTheDocument();
  });

  it("disables zoom-out and reset at world scale, enables them after zooming in", async () => {
    renderMap();
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });
    const zoomOut = screen.getByRole("button", { name: /zoom out/i });
    const reset = screen.getByRole("button", { name: /reset map to world view/i });

    expect(zoomOut).toBeDisabled();
    expect(reset).toBeDisabled();
    expect(zoomIn).not.toBeDisabled();

    act(() => {
      fireEvent.click(zoomIn);
    });

    expect(zoomOut).not.toBeDisabled();
    expect(reset).not.toBeDisabled();
  });

  it("applies a scale transform to the country group when zoomed and resets it", async () => {
    const { container } = renderMap();
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });

    const groupBefore = container.querySelector(".cx-map__svg g");
    expect(groupBefore?.getAttribute("transform")).toContain("scale(1)");

    act(() => {
      fireEvent.click(zoomIn);
    });
    const group = container.querySelector(".cx-map__svg g");
    const t = group?.getAttribute("transform") ?? "";
    const scale = Number(/scale\(([\d.]+)\)/.exec(t)?.[1]);
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThanOrEqual(8);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /reset map to world view/i }));
    });
    expect(container.querySelector(".cx-map__svg g")?.getAttribute("transform")).toContain(
      "scale(1)",
    );
  });

  it("caps the scale at 8x no matter how many times you zoom in", async () => {
    const { container } = renderMap();
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });
    for (let i = 0; i < 20; i++) {
      act(() => {
        fireEvent.click(zoomIn);
      });
    }
    const t = container.querySelector(".cx-map__svg g")?.getAttribute("transform") ?? "";
    const scale = Number(/scale\(([\d.]+)\)/.exec(t)?.[1]);
    expect(scale).toBeLessThanOrEqual(8);
    expect(scale).toBeGreaterThan(7);
    // zoom-in should now be disabled at the cap
    expect(zoomIn).toBeDisabled();
  });

  it("still fires onSelect when a country is clicked (no accidental pan)", async () => {
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect });
    await screen.findByRole("button", { name: /zoom in/i });
    await waitFor(() => {
      expect(container.querySelector("path.cx-map__country--live")).toBeTruthy();
    });
    const live = container.querySelector("path.cx-map__country--live")!;
    act(() => {
      fireEvent.click(live);
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0]).toMatch(/^[A-Z]{2}$/);
  });

  it("lets a wheel-down pass through at world scale (page scroll not trapped)", async () => {
    const { container } = renderMap();
    await screen.findByRole("button", { name: /zoom in/i });
    const svg = container.querySelector(".cx-map__svg")!;

    // Wheel-down at k=1 cannot zoom out: it must NOT be preventDefault'd and
    // must NOT change the transform (fireEvent returns false when a handler
    // calls preventDefault on a cancelable event).
    const passedThrough = fireEvent.wheel(svg, { deltaY: 120, clientX: 400, clientY: 200 });
    expect(passedThrough).toBe(true);
    expect(container.querySelector(".cx-map__svg g")?.getAttribute("transform")).toContain(
      "scale(1)",
    );

    // Wheel-up zooms in and IS captured.
    let captured = true;
    act(() => {
      captured = fireEvent.wheel(svg, { deltaY: -120, clientX: 400, clientY: 200 });
    });
    expect(captured).toBe(false);
    const t = container.querySelector(".cx-map__svg g")?.getAttribute("transform") ?? "";
    expect(Number(/scale\(([\d.]+)\)/.exec(t)?.[1])).toBeGreaterThan(1);
  });

  it("recovers from pointercancel: the next tap still selects (no stuck drag)", async () => {
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect });
    const zoomIn = await screen.findByRole("button", { name: /zoom in/i });
    await waitFor(() => {
      expect(container.querySelector("path.cx-map__country--live")).toBeTruthy();
    });
    act(() => {
      fireEvent.click(zoomIn); // panning only arms when zoomed
    });
    const svg = container.querySelector(".cx-map__svg")!;

    // Start a pan, move past the 3px threshold, then let the OS cancel the
    // gesture (touch takeover) instead of a clean pointerup.
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(window, { clientX: 140, clientY: 140 });
      fireEvent(window, new Event("pointercancel"));
    });
    const live = container.querySelector("path.cx-map__country--live")!;
    act(() => {
      fireEvent.click(live);
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("shapes with no rating of their own", () => {
  function Where() {
    return <output data-testid="where">{useLocation().pathname}</output>;
  }
  const renderAt = (onSelect?: (iso2: string) => void) => render(
    <MemoryRouter>
      <CountryRiskMap onSelect={onSelect} />
      <Where />
    </MemoryRouter>,
  );

  it("colours a territory as covered and opens its page, even on the dashboard", async () => {
    const onSelect = vi.fn();
    const { container } = renderAt(onSelect);
    await screen.findByRole("combobox", { name: "Find on map" });
    const greenland = container.querySelector('path[data-place="greenland"]')!;
    expect(greenland.getAttribute("aria-label")).toMatch(/^Greenland: covered under Denmark \(\d\.\d, Lower\)$/);
    expect(greenland.getAttribute("fill")).toContain("-low)");
    expect(greenland.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(greenland.getAttribute("role")).toBe("link");
    fireEvent.keyDown(greenland, { key: "Enter" });
    expect(screen.getByTestId("where")).toHaveTextContent("/countries/greenland");
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByText("Covered under another rating")).toBeInTheDocument();
    expect(screen.getByText("Not rated")).toBeInTheDocument();
  });

  it("says a disputed area is not rated, and leaves empty land unclickable", async () => {
    const { container } = renderAt();
    await screen.findByRole("combobox", { name: "Find on map" });
    const sahara = container.querySelector('path[data-place="western-sahara"]')!;
    expect(sahara.getAttribute("aria-label")).toBe("Western Sahara: not rated. Its status is disputed.");
    for (const slug of ["northern-cyprus", "somaliland"]) expect(container.querySelector(`path[data-place="${slug}"]`)).not.toBeNull();
    const southern = container.querySelector('path[data-place="french-southern-territories"]')!;
    expect(southern.getAttribute("aria-label")).toContain("No permanent population");
    expect(southern.getAttribute("tabindex")).toBeNull();
    fireEvent.click(southern);
    expect(screen.getByTestId("where").textContent).toBe("/");
    fireEvent.click(sahara);
    expect(screen.getByTestId("where")).toHaveTextContent("/countries/western-sahara");
  });

  it("offers the places in the map's finder", async () => {
    renderAt();
    const finder = await screen.findByRole("combobox", { name: "Find on map" });
    expect(screen.getByRole("option", { name: "Greenland: covered under Denmark" })).toBeInTheDocument();
    fireEvent.change(finder, { target: { value: "crimea" } });
    expect(screen.getByTestId("where")).toHaveTextContent("/countries/crimea");
  });
});
