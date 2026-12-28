import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { CustomerCheckPdf } from "../src/components/CustomerCheckPdf.js";
import { CustomerCheckInputError, readCustomerLinks, runCustomerCheck } from "../src/data/customerCheck.js";
import { authoriseDeveloperApiRequest } from "../server/services/developerApiAccess.js";

/** One accepted request is one customer check in the key's usage record; the countries sent are not stored. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }
  res.setHeader("Cache-Control", "no-store");
  const format = String(req.query?.format ?? "json").toLowerCase();
  if (format !== "json" && format !== "pdf") return res.status(400).json({ error: "Unsupported format. Use json or pdf." });
  let links;
  try {
    links = readCustomerLinks(typeof req.body === "string" ? JSON.parse(req.body) : req.body);
  } catch (error) {
    // Checked before the key is counted, so a badly formed request never uses up a paid check.
    const message = error instanceof CustomerCheckInputError ? error.message : "The request is not valid JSON.";
    return res.status(400).json({ error: message });
  }
  const access = await authoriseDeveloperApiRequest(req, res, "/api/customer-check");
  if (!access) return;
  const result = runCustomerCheck(links);
  if (format === "json") return res.status(200).json(result);
  const pdf = await renderToBuffer(<CustomerCheckPdf result={result} />);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="regactions-customer-check-${result.checkedAt.slice(0, 10)}.pdf"`);
  return res.status(200).send(pdf);
}
