import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { loadInventory } from "./inventory.js";
import { checkSchedules } from "./watcher.js";
import { triage } from "./triager.js";
import { morningReport } from "./reporter.js";
import { Checkpoint } from "./checkpoint.js";

async function defaultFixer() {
  return { status: "held", detail: "queued for Tirion worker" };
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

    // Triager -> Fixer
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
