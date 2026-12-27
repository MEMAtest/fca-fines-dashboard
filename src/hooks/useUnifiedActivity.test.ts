import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { fetchUnifiedActivity } from "../api.js";
import { useUnifiedActivity } from "./useUnifiedActivity.js";

vi.mock("../api.js", () => ({ fetchUnifiedActivity: vi.fn() }));

it("never shows one filter's figures under another", async () => {
  let release!: (value: unknown) => void;
  vi.mocked(fetchUnifiedActivity)
    .mockResolvedValueOnce({ filter: "FCA" } as never)
    .mockReturnValueOnce(new Promise((resolve) => { release = resolve; }) as never);
  const { result, rerender } = renderHook(({ regulator }) => useUnifiedActivity({ regulator }), { initialProps: { regulator: "FCA" } });
  await waitFor(() => expect(result.current.data).toEqual({ filter: "FCA" }));
  rerender({ regulator: "SEC" });
  expect(result.current).toEqual({ data: null, error: false, loading: true });
  release({ filter: "SEC" });
  await waitFor(() => expect(result.current.data).toEqual({ filter: "SEC" }));
});
