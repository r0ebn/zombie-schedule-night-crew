import { test } from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { runOnce } from "../src/crew.js";

test("crew runOnce repairs safe findings and holds human ones", async () => {
  await rm("runs/state.json", { force: true });
  await rm("runs/run.log", { force: true });
  await rm("runs/inventory.repaired.json", { force: true });
  const report = await runOnce("sample/inventory.json", new Date("2026-12-19T12:00:00Z"));
  assert.match(report.markdown, /Morning Report/);
  assert.match(report.markdown, /disabled zombie schedule comp-promo-2026/);
  assert.match(report.markdown, /set stopBoundDays=30 on unbounded-cleanup/);
  assert.match(report.markdown, /missing-owner/);
  assert.match(report.markdown, /stale-heartbeat/);
  assert.equal(report.summaryHash.length, 64);
});
