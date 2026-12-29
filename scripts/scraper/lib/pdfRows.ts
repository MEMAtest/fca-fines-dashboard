/**
 * Text of a PDF with every line in the order it is printed. Some files (Korea's FSS notices among them) store the
 * numbers of a line after its words, so plain extraction gives "과태료 백만원 100" for a printed "과태료 100백만원".
 */
import { getDocumentProxy } from "unpdf";
import { fetchBinary } from "./euFineHelpers.js";

export interface PlacedText { text: string; x: number; y: number; width: number; size: number }

/** Joins pieces into printed lines, top to bottom and left to right. A gap wider than a fifth of the letter size is a space. */
export function printedLines(pieces: PlacedText[]) {
  const lines: PlacedText[][] = [];
  for (const piece of pieces.filter(({ text }) => text.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - piece.y) <= Math.max(line[0].size, piece.size) * 0.35) line.push(piece);
    else lines.push([piece]);
  }
  return lines.map((line) => {
    let text = "";
    let end: number | null = null;
    for (const piece of line.sort((a, b) => a.x - b.x)) {
      const spaced = end !== null && piece.x - end > piece.size * 0.2;
      text += (spaced ? " " : "") + piece.text;
      end = piece.x + piece.width;
    }
    return text.replace(/\s+/g, " ").trim();
  });
}

export async function readPdfRows(pdf: Uint8Array, maxPages = Number.POSITIVE_INFINITY) {
  const document = await getDocumentProxy(new Uint8Array(pdf), { verbosity: 0 });
  const pages: string[] = [];
  for (let number = 1; number <= Math.min(document.numPages, maxPages); number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    const pieces = (content.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>).flatMap((item) =>
      item.str && item.transform
        ? [{ text: item.str, x: item.transform[4]!, y: item.transform[5]!, width: item.width ?? 0, size: item.height || Math.abs(item.transform[3]!) || 10 }]
        : []);
    pages.push(printedLines(pieces).join("\n"));
  }
  return pages.join("\n");
}

export async function fetchPdfRows(url: string) {
  const buffer = await fetchBinary(url, { maxRedirects: 5, timeout: 120_000, maxContentLength: 200 * 1024 * 1024 });
  if (buffer.subarray(0, 4).toString("latin1") !== "%PDF") throw new Error(`Not a PDF response from ${url}`);
  return readPdfRows(buffer);
}
