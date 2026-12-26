import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RegulatorComparison, WithoutLargest } from "./AskAnalysis.js";
import type { Answer } from "../data/ask.js";

const answer: Answer = {
  n:6, priced:3, total:450, held:0,
  regulators:[{label:"FCA",n:4,total:150},{label:"BaFin",n:2,total:300}],
  years:[],themes:[],names:[],records:[],
  largest:{day:"2024-01-01",firm:"Example",amount:300,regulator:"BaFin",url:null}
};
it("compares activity separately from money, using all matches rather than the first page",()=>{
  render(<><RegulatorComparison a={answer}/><WithoutLargest a={answer}/></>);
  expect(screen.getByText(/FCA · 4 records among 2/)).toBeTruthy();
  expect(screen.getByText(/BaFin · £300 among 2/)).toBeTruthy();
  expect(screen.getByText("£150")).toBeTruthy();
  expect(screen.getByText(/3 records without a confirmed amount/)).toBeTruthy();
});
it("avoids invented totals or rankings where only one amount is known",()=>{
  const single={...answer,priced:1,total:300,regulators:[{label:"FCA",n:3,total:0},{label:"BaFin",n:3,total:300}]};
  render(<><RegulatorComparison a={single}/><WithoutLargest a={single}/></>);
  expect(screen.getByText(/FCA, BaFin tied at 3 records/)).toBeTruthy();
  expect(screen.getByText(/enough regulators/)).toBeTruthy();
  expect(screen.getByText(/leaves no amounts/)).toBeTruthy();
  expect(screen.queryByText(/£0/)).toBeNull();
});
