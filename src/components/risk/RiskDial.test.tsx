import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RiskDial } from "./RiskDial.js";

it("points the needle at the score and names the band", () => {
  const { container } = render(<RiskDial score={7.5} band="very-high" />);
  expect(screen.getByRole("img")).toHaveAccessibleName("Country risk score 7.5 out of 10, very high risk.");
  expect(container.querySelector(".risk-dial__needle")).toHaveAttribute("transform", "rotate(45 200 196)");
  expect(container.querySelectorAll(".is-current")).toHaveLength(1);
});

it("never shows a missing score as low risk", () => {
  const { container } = render(<RiskDial score={null} band={null} missing="Not scored" />);
  expect(screen.getByRole("img")).toHaveAccessibleName("Not scored. This is not a low-risk result.");
  expect(container.querySelector(".risk-dial__needle, .is-current")).toBeNull();
});
