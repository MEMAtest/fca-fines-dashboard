import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { regulatorFigures } from "../../utils/regulatorFigures.js";
import { RegulatorComparison } from "./RegulatorComparison.js";

it("names both regulators at the top of the table, beside their logos", () => {
  const side = (code: string) => ({ code, figures: regulatorFigures([]), largest: [] });
  render(<MemoryRouter><RegulatorComparison sides={[side("FCA"), side("JFSC")]} options={["JFSC"]} onChoose={() => {}} scope="All years" search="" onOpen={() => {}} /></MemoryRouter>);
  for (const name of ["FCA", "JFSC"]) expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
});
