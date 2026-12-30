/**
 * Polite PDF text extraction for slow government hosts: bounded concurrency,
 * a small pause after every request, and large-output-safe pdftotext.
 */
import { execFile, spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fetchBinary, mapWithConcurrency } from "./euFineHelpers.js";

const execFileAsync = promisify(execFile);

export interface PoliteOptions {
  concurrency: number;
  delayMs: number;
}

export const POLITE_DEFAULTS: PoliteOptions = { concurrency: 2, delayMs: 400 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function pdfBufferToText(buffer: Buffer): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "mema-polite-pdf-"));
  const file = join(dir, "document.pdf");
  try {
    await writeFile(file, buffer);
    const { stdout } = await execFileAsync("pdftotext", ["-layout", file, "-"], {
      maxBuffer: 256 * 1024 * 1024,
    });
    return stdout.replace(/\r\n/g, "\n");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

let scans: boolean | undefined;
/** True where scanned pages can be read (tesseract with Spanish, as on the daily run). */
export function canReadScans(): boolean {
  return (scans ??= /^spa$/m.test(spawnSync("tesseract", ["--list-langs"], { encoding: "utf8" }).stdout ?? ""));
}

/** The words on a scanned document's last pages, where a decision says what it imposes. */
export async function scannedPdfToText(buffer: Buffer, language: string, lastPages = 5): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "mema-scan-"));
  const file = join(dir, "document.pdf");
  try {
    await writeFile(file, buffer);
    const { stdout: info } = await execFileAsync("pdfinfo", [file]);
    const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1] ?? 1);
    await execFileAsync("pdftoppm", ["-r", "200", "-gray", "-png", "-f", String(Math.max(1, pages - lastPages + 1)), file, join(dir, "page")], { timeout: 180_000 });
    let text = "";
    for (const page of (await readdir(dir)).filter((name) => name.endsWith(".png")).sort()) {
      const { stdout } = await execFileAsync("tesseract", [join(dir, page), "-", "-l", language], { maxBuffer: 16 * 1024 * 1024, timeout: 180_000 });
      text += `${stdout}\n`;
    }
    return text;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function fetchPdfText(url: string, options: { scanLanguage?: string } = {}): Promise<string> {
  const buffer = await fetchBinary(url, { maxRedirects: 5, timeout: 120_000, maxContentLength: 200 * 1024 * 1024 });
  if (buffer.subarray(0, 4).toString("latin1") !== "%PDF") {
    throw new Error(`Not a PDF response from ${url}`);
  }
  const text = await pdfBufferToText(buffer);
  return options.scanLanguage && text.trim().length < 200 && canReadScans() ? scannedPdfToText(buffer, options.scanLanguage) : text;
}

/**
 * Run `task` over `items` with at most `concurrency` in flight and `delayMs`
 * of quiet time after each request completes (per worker).
 */
export async function politeMap<T, U>(
  items: T[],
  task: (item: T, index: number) => Promise<U>,
  options: PoliteOptions = POLITE_DEFAULTS,
  onProgress?: (done: number, total: number) => void,
): Promise<U[]> {
  let done = 0;
  return mapWithConcurrency(items, options.concurrency, async (item, index) => {
    try {
      return await task(item, index);
    } finally {
      done += 1;
      onProgress?.(done, items.length);
      await sleep(options.delayMs);
    }
  });
}

/** True when the host says the document does not exist (a permanently dead link, not a transient failure). */
export function isNotFound(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return status === 404 || status === 410;
}
