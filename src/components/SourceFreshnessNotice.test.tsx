import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SourceFreshnessNotice } from "./SourceFreshnessNotice.js";

afterEach(() => vi.unstubAllGlobals());

it("warns about missing recent notices without displaying the internal check date", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { FCA: { lastSuccessAt: "2026-11-04T05:49:00Z", latestStatus: "error", failureClass: "blocked" } } }),
  }));
  render(<SourceFreshnessNotice code="FCA" />);

  const notice = await screen.findByRole("note");
  expect(notice).toHaveTextContent(/newer notices may not be shown here/i);
  expect(notice).not.toHaveTextContent(/last checked|last verified|november|blocked/i);
});
