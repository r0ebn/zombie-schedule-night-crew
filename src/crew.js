import { loadInventory } from "./inventory.js";
import { checkSchedules } from "./watcher.js";
import { triage } from "./triager.js";
import { morningReport } from "./reporter.js";

export async function runOnce(inventoryPath = "sample/inventory.json", now = new Date()) {
  const inventory = await loadInventory(inventoryPath);
  const findings = checkSchedules(inventory, now);
  const held = [];
  const skipped = [];
  for (const finding of findings) {
    const decision = triage(finding);
    const line = `${finding.id}: ${finding.evidence} (${decision.reason})`;
    if (decision.action === "human") held.push(line);
    else skipped.push(`${line} [repair queued for Tirion worker]`);
  }
  return morningReport({ held, skipped, costUsd: 0, links: {} });
}

if (process.argv[1]?.endsWith("crew.js")) {
  const report = await runOnce(process.argv[3] ?? "sample/inventory.json");
  console.log(report.markdown);
}
