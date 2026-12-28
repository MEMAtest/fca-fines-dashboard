import { expect, it } from "vitest";
import type { DbReadyRecord } from "../lib/euFineHelpers.js";
import { dropUnread } from "../scrapeSebi.js";

const batch = (...hashes: string[]) => hashes.map((contentHash) => ({ contentHash }) as DbReadyRecord);

it("leaves a stored order alone when its document could not be fetched", () => {
  const records = batch("read", "stored-unread", "new-unread", "read-too");
  dropUnread(records, new Set(["stored-unread", "new-unread"]), new Set(["read", "stored-unread"]));
  expect(records.map((record) => record.contentHash)).toEqual(["read", "new-unread", "read-too"]);
});
it("stops when most documents could not be read", () => {
  expect(() => dropUnread(batch("a", "b", "c"), new Set(["a", "b"]), new Set())).toThrow(/pdftotext/);
});
