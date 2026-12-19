import { test } from "node:test";
import assert from "node:assert/strict";
import { runOnce } from "../src/crew.js";

test("crew runOnce reports held and queued findings", async () => {
  const report = await runOnce("sample/inventory.json", new Date("2026-12-19T12:00:00Z"));
  assert.match(report.markdown, /Morning Report/);
  assert.match(report.markdown, /missing-owner/);
  assert.match(report.markdown, /repair queued for Tirion worker/);
  assert.equal(report.summaryHash.length, 64);
});
