import { appendFile, mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { loadInventory } from "./inventory.js";
import { checkSchedules } from "./watcher.js";
import { triage } from "./triager.js";
import { applySafeRepair } from "./fixer.js";
import { morningReport } from "./reporter.js";
import { Checkpoint } from "./checkpoint.js";

const REPAIRED_INVENTORY_PATH = "runs/inventory.repaired.json";
const DEFAULT_INVENTORY_PATH = "sample/inventory.json";

async function loadBaseInventory() {
  try {
    return await loadInventory(REPAIRED_INVENTORY_PATH);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return loadInventory(DEFAULT_INVENTORY_PATH);
    }
    throw err;
  }
}

async function defaultFixer(finding) {
  const base = await loadBaseInventory();
  const { inventory: repaired, detail } = applySafeRepair(base, finding);
  await mkdir(dirname(REPAIRED_INVENTORY_PATH), { recursive: true });
  const tmpPath = `${REPAIRED_INVENTORY_PATH}.tmp`;
  await writeFile(tmpPath, JSON.stringify(repaired, null, 2), "utf8");
  await rename(tmpPath, REPAIRED_INVENTORY_PATH);
  return { status: "fixed", detail };
}

async function runWatcher(inventoryPath, now) {
  const base = inventoryPath.startsWith("/") ? dirname(inventoryPath) : process.cwd();
  const inventory = await loadInventory(inventoryPath, base);
  return checkSchedules(inventory, now);
}

function runTriager(finding) {
  return triage(finding);
}

async function runFixer(fixer, finding) {
  return fixer({
    id: finding.id,
    scheduleId: finding.scheduleId,
    kind: finding.kind,
    evidence: finding.evidence,
    idempotencyKey: finding.idempotencyKey,
  });
}

function runReporter(summary) {
  return morningReport({ ...summary, costUsd: 0, links: {} });
}

export async function runCrew({
  inventoryPath = "sample/inventory.json",
  statePath = "runs/state.json",
  logPath = "runs/run.log",
  now = new Date(),
  fixer = defaultFixer,
} = {}) {
  await mkdir(dirname(statePath), { recursive: true });
  await mkdir(dirname(logPath), { recursive: true });

  const checkpoint = new Checkpoint(statePath);
  await checkpoint.load();

  async function record(role, event, fields = {}) {
    checkpoint.nextStep();
    const entry = checkpoint.appendLog({ role, event, ...fields });
    await appendFile(logPath, `${JSON.stringify(entry)}\n`, "utf8");
    // Persist after every log line so a pulled plug never loses the
    // hash chain head or a finished step.
    await checkpoint.save();
  }

  // Watcher -> Triager
  const findings = await runWatcher(inventoryPath, now);
  await record("Watcher", "watcher.findings", { count: findings.length });

  const fixed = [];
  const held = [];
  const skipped = [];

  for (const finding of findings) {
    if (checkpoint.isDone(finding.idempotencyKey)) {
      skipped.push(`${finding.id}: already done, skipped on resume`);
      continue;
    }

    const decision = runTriager(finding);
    const line = `${finding.id}: ${finding.evidence} (${decision.reason})`;
    await record("Triager", "triager.decision", {
      findingId: finding.id,
      action: decision.action,
      reason: decision.reason,
    });

    if (decision.action === "human") {
      held.push(line);
      continue;
    }

    // Triager -> Fixer. Record intent before the impactful step: if the
    // plug is pulled mid-repair, the restart sees the pending key and
    // re-checks the idempotent repair instead of repeating its effect.
    const resumed = checkpoint.isPending(finding.idempotencyKey);
    checkpoint.markPending(finding.idempotencyKey);
    await record("Fixer", "fixer.start", {
      findingId: finding.id,
      idempotencyKey: finding.idempotencyKey,
      resumed,
    });
    const result = await runFixer(fixer, finding);
    await record("Fixer", "fixer.result", {
      findingId: finding.id,
      status: result.status,
      detail: result.detail,
    });

    if (result.status === "fixed") {
      fixed.push(result.detail ? `${line} [${result.detail}]` : line);
    } else {
      held.push(result.detail ? `${line} [repair ${result.detail}]` : line);
    }

    if (result.status === "fixed") {
      checkpoint.markDone(finding.idempotencyKey);
      checkpoint.clearPending(finding.idempotencyKey);
      if (resumed) {
        skipped.push(
          `${finding.id}: resumed after restart, repair re-checked idempotently, no duplicate effect`,
        );
      }
    }
    await checkpoint.save();
  }

  // -> Reporter
  const report = runReporter({ fixed, held, skipped });
  await record("Reporter", "reporter.done", {
    summaryHash: report.summaryHash,
    fixed: fixed.length,
    held: held.length,
    skipped: skipped.length,
  });
  await checkpoint.save();

  return report;
}

export async function runOnce(inventoryPath = "sample/inventory.json", now = new Date()) {
  return runCrew({
    inventoryPath,
    statePath: "runs/state.json",
    logPath: "runs/run.log",
    now,
  });
}

if (process.argv[1]?.endsWith("crew.js")) {
  const arg = process.argv[3] ?? "sample/inventory.json";
  if (!/^sample\/[A-Za-z0-9._-]+\.json$/.test(arg)) {
    throw new Error("Inventory path must be a .json file under sample/");
  }
  const report = await runOnce(arg);
  console.log(report.markdown);
}
