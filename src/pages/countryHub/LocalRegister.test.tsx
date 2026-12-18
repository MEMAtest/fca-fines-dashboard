import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import dataset from "./register.json" with {type:"json"};
import { LocalRegister } from "./LocalRegister.js";
it("keeps the archive scoped and preserves the court reversal",()=>{
  expect(Object.values(dataset).map(rows=>rows.length)).toEqual([99,448,253,16,8,7,50,147]);
  for(const row of Object.values(dataset).flat()){
    expect(String(row[3])).toMatch(/^https:\/\/(www\.superbancos\.gob\.pa|www\.bvifsc\.vg|www\.fscmauritius\.org|fsaseychelles\.sc|scb\.gov\.bs|www\.belizefsc\.org\.bz|(?:www|cdn)\.bma\.bm|www\.cima\.ky)\//);
  }
  expect(dataset.PA.filter(x=>x[1]==="CAPITAL BANK, INC.").map(x=>x[4])).toEqual([null,null]);
  expect(dataset.PA.find(x=>String(x[5]).includes("2022"))?.[1]).toContain("BANESCO");
});
it("matches SBP's 2026 rows, resets amounts after search, and paginates",()=>{
  render(<LocalRegister code="PA"/>);
  fireEvent.click(screen.getByLabelText("Next entries"));
  fireEvent.click(screen.getByLabelText("2026: 3 entries"));
  expect(screen.getByText("B/.60,000")).toBeTruthy();
  expect(screen.getAllByRole("link")).toHaveLength(3);
  fireEvent.change(screen.getByLabelText("Search publications"),{target:{value:"unibank"}});
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.queryByText("B/.60,000")).toBeNull();
});
