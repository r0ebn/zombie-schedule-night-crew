import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCrew } from "../src/crew.js";

const SAMPLE_NOW = new Date("2026-12-19T12:00:00Z");

const SAMPLE_INVENTORY = {
  schedules: [
    {
      id: "comp-promo-2026",
      name: "Winter Competition Schedule",
      enabled: true,
      owner: "growth-team",
      cron: "0 9 * * *",
      endDate: "2026-12-18",
      heartbeatAt: "2026-12-19",
      stopBoundDays: 30,
    },
    {
      id: "orphan-report-sync",
      name: "Orphan Report Sync",
      enabled: true,
      owner: null,
      cron: "0 6 * * 1",
      endDate: "2027-06-01",
      heartbeatAt: "2026-12-19",
      stopBoundDays: 60,
    },
    {
      id: "unbounded-cleanup",
      name: "Unbounded Cleanup Job",
      enabled: true,
      owner: "platform-team",
      cron: "0 3 * * *",
      endDate: "2027-06-01",
      heartbeatAt: "2026-12-19",
      stopBoundDays: null,
    },
    {
      id: "stale-billing-export",
      name: "Billing Export Job",
      enabled: true,
      owner: "finance-team",
      cron: "0 */6 * * *",
      endDate: "2027-06-01",
      heartbeatAt: "2026-12-10",
      stopBoundDays: 90,
    },
    {
      id: "healthy-metrics-rollup",
      name: "Daily Metrics Rollup",
      enabled: true,
      owner: "team",
      cron: "0 1 * * *",
      endDate: "2027-06-01",
      heartbeatAt: "2026-12-19",
      stopBoundDays: 90,
    },
  ],
};

function parseAndVerifyLogChain(rawLog) {
  const lines = rawLog.trim().split("\n").filter(Boolean);
  const entries = lines.map((line) => JSON.parse(line));
  assert.ok(entries.length > 0, "expected non-empty log");

  let expectedPrevHash = "genesis";
  for (const entry of entries) {
    assert.equal(entry.prevHash, expectedPrevHash);
    assert.equal(typeof entry.hash, "string");
    assert.equal(entry.hash.length, 64);
    assert.ok(entry.role);
    assert.ok(entry.event);
    expectedPrevHash = entry.hash;
  }
  return entries;
}

test("runCrew hands over repair findings, logs hash chain, and resumes without re-fixing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "crew-handover-"));
  try {
    const inventoryPath = join(dir, "inventory.json");
    const statePath = join(dir, "nested", "state", "state.json");
    const logPath = join(dir, "nested", "logs", "run.log");
    await writeFile(inventoryPath, JSON.stringify(SAMPLE_INVENTORY, null, 2), "utf8");

    const receivedTasks = [];
    const fakeFixer = async (task) => {
      receivedTasks.push(task);
      return { status: "fixed", detail: "applied repair" };
    };

    const report1 = await runCrew({
      inventoryPath,
      statePath,
      logPath,
      now: SAMPLE_NOW,
      fixer: fakeFixer,
    });

    // Only repair findings reach the fixer.
    assert.deepEqual(
      receivedTasks.map((t) => t.id),
      ["comp-promo-2026:zombie", "unbounded-cleanup:missing-stop-bound"]
    );
    for (const task of receivedTasks) {
      assert.equal(typeof task.id, "string");
      assert.equal(typeof task.evidence, "string");
      assert.equal(typeof task.idempotencyKey, "string");
    }

    assert.match(report1.markdown, /Summary hash: [0-9a-f]{64}/);
    assert.match(report1.markdown, new RegExp(`Summary hash: ${report1.summaryHash}`));
    assert.match(report1.markdown, /comp-promo-2026:zombie.*\[applied repair\]/);
    assert.match(report1.markdown, /unbounded-cleanup:missing-stop-bound.*\[applied repair\]/);
    assert.match(report1.markdown, /orphan-report-sync:missing-owner/);
    assert.match(report1.markdown, /stale-billing-export:stale-heartbeat/);

    // Checkpoint holds only repair keys; human findings are not marked done.
    const state1 = JSON.parse(await readFile(statePath, "utf8"));
    assert.deepEqual(
      state1.done,
      receivedTasks.map((t) => t.idempotencyKey)
    );

    const entries1 = parseAndVerifyLogChain(await readFile(logPath, "utf8"));
    assert.ok(entries1.some((e) => e.role === "Watcher" && e.event === "watcher.findings"));
    assert.ok(entries1.some((e) => e.role === "Triager" && e.event === "triager.decision" && e.findingId));
    assert.ok(entries1.some((e) => e.role === "Fixer" && e.event === "fixer.result" && e.findingId));
    assert.ok(entries1.some((e) => e.role === "Reporter" && e.event === "reporter.done"));
    assert.equal(state1.lastHash, entries1[entries1.length - 1].hash);

    // Second run skips done findings and never calls fixer again.
    let callsOnResume = 0;
    const report2 = await runCrew({
      inventoryPath,
      statePath,
      logPath,
      now: SAMPLE_NOW,
      fixer: async () => {
        callsOnResume += 1;
        return { status: "fixed", detail: "should not run" };
      },
    });

    assert.equal(callsOnResume, 0);
    assert.match(report2.markdown, /comp-promo-2026:zombie: already done, skipped on resume/);
    assert.match(report2.markdown, /unbounded-cleanup:missing-stop-bound: already done, skipped on resume/);
    assert.match(report2.markdown, /Summary hash: [0-9a-f]{64}/);

    const entries2 = parseAndVerifyLogChain(await readFile(logPath, "utf8"));
    assert.ok(entries2.length > entries1.length);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("runCrew default fixer applies the safe repair and reports fixed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "crew-default-fixer-"));
  try {
    const inventoryPath = join(dir, "inventory.json");
    const statePath = join(dir, "state.json");
    const logPath = join(dir, "run.log");
    await writeFile(inventoryPath, JSON.stringify(SAMPLE_INVENTORY, null, 2), "utf8");

    const report = await runCrew({
      inventoryPath,
      statePath,
      logPath,
      now: SAMPLE_NOW,
    });

    assert.match(report.markdown, /## Fixed/);
    assert.match(report.markdown, /comp-promo-2026:zombie/);
    assert.match(report.markdown, /Summary hash: [0-9a-f]{64}/);
    const entries = parseAndVerifyLogChain(await readFile(logPath, "utf8"));
    const fixerEntries = entries.filter((e) => e.event === "fixer.result");
    assert.equal(fixerEntries.length, 2);
    for (const entry of fixerEntries) {
      assert.equal(entry.status, "fixed");
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("pull plug mid-repair: restart resumes pending, no duplicate effect, chain intact", async () => {
  const dir = await mkdtemp(join(tmpdir(), "crew-pullplug-"));
  try {
    const inventoryPath = join(dir, "inventory.json");
    const statePath = join(dir, "state.json");
    const logPath = join(dir, "run.log");
    await writeFile(inventoryPath, JSON.stringify(SAMPLE_INVENTORY, null, 2), "utf8");

    const effects = [];
    const crashingFixer = async (finding) => {
      effects.push(finding.id);
      throw new Error("simulated power pull mid-repair");
    };
    await assert.rejects(
      runCrew({ inventoryPath, statePath, logPath, now: SAMPLE_NOW, fixer: crashingFixer }),
      /power pull/,
    );

    const idempotentFixer = async (finding) => {
      if (!effects.includes(finding.id)) effects.push(finding.id);
      return { status: "fixed", detail: "already repaired" };
    };
    const report = await runCrew({
      inventoryPath,
      statePath,
      logPath,
      now: SAMPLE_NOW,
      fixer: idempotentFixer,
    });

    assert.match(report.markdown, /resumed after restart/);
    assert.match(report.markdown, /no duplicate effect/);
    const entries = parseAndVerifyLogChain(await readFile(logPath, "utf8"));
    const starts = entries.filter((e) => e.event === "fixer.start");
    assert.ok(starts.some((e) => e.resumed === true));
    const state = JSON.parse(await readFile(statePath, "utf8"));
    assert.equal(state.pending.length, 0);
    assert.equal(state.done.length, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
