import { test } from "node:test";
import assert from "node:assert/strict";
import { exclusions, guardedUrl, weekBoundaries } from "./commercial-week.js";

test("two completed UTC weeks; Sunday never includes the partial week", () => {
  const dates = weekBoundaries(new Date("2027-01-03T23:59:59Z"));
  assert.deepEqual(dates.map(d => d.slice(0, 10)), ["2026-12-14", "2026-12-21", "2026-12-28"]);
  assert.equal(weekBoundaries(new Date("2027-01-04T00:00:00Z"))[2], "2027-01-04T00:00:00.000Z");
});

test("explicit target required, wrong host and database rejected", () => {
  const prior = process.env;
  try {
    process.env = { REGACTIONS_DATABASE_URL: "postgres://db.invalid/demo" };
    assert.throws(guardedUrl);
    process.env.REGACTIONS_EXPECTED_DB_HOST = "db.invalid";
    process.env.REGACTIONS_EXPECTED_DB_NAME = "other";
    assert.throws(guardedUrl);
    process.env.REGACTIONS_EXPECTED_DB_NAME = "demo";
    assert.equal(guardedUrl(), "postgres://db.invalid/demo");
    process.env.REGACTIONS_EXPECTED_DB_HOST = "other.invalid";
    assert.throws(guardedUrl);
  } finally { process.env = prior; }
});

test("known test, browser automation and internal identities excluded", () => {
  const pattern = new RegExp(exclusions.replace("\\M", "\\b"), "i");
  for (const name of ["Internal", "Playwright", "HeadlessChrome", "demo", "Synthetic", "MEMA Consultants", "memaconsultants.com", "RegActions", "rehearsal", "Googlebot"]) {
    assert.match(name, pattern);
  }
  assert.doesNotMatch("Bank Ltd.", pattern);
});
