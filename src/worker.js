import { runCrew } from "./crew.js";

// Omega subagent worker: reads the task on stdin, runs one crew cycle,
// prints the morning report. Omega supervises this process.
let task = "";
for await (const chunk of process.stdin) task += chunk;

const report = await runCrew({
  inventoryPath: process.env.CREW_INVENTORY ?? "sample/inventory.json",
  statePath: process.env.CREW_STATE ?? "runs/state.json",
  logPath: process.env.CREW_LOG ?? "runs/run.log",
});
console.log(JSON.stringify({ task: task.trim(), summaryHash: report.summaryHash }));
console.log(report.markdown);
