import { spawn } from "node:child_process";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { Checkpoint } from "./checkpoint.js";

// The night crew runs on Omega: every cycle is an Omega subagent session
// supervising the crew worker. Checkpoint + hash chained log survive a kill;
// a restart skips finished findings and never repeats a repair.
export async function runOmegaCrew({
  cycles = 1,
  intervalMs = 0,
  statePath = "runs/omega-state.json",
  logPath = "runs/omega.log",
  omegaBin = "node_modules/.bin/omega",
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  await mkdir(dirname(statePath), { recursive: true });
  await mkdir(dirname(logPath), { recursive: true });
  const checkpoint = new Checkpoint(statePath);
  await checkpoint.load();

  async function record(event, fields = {}) {
    checkpoint.nextStep();
    const entry = checkpoint.appendLog({ role: "Omega", event, ...fields });
    await appendFile(logPath, `${JSON.stringify(entry)}\n`, "utf8");
    await checkpoint.save();
    return entry;
  }

  await record("omega.run.start", { cycles, intervalMs });
  const results = [];
  for (let cycle = 1; cycle <= cycles; cycle++) {
    const started = new Date().toISOString();
    const outcome = await runOmegaCycle(omegaBin, cycle);
    results.push(outcome);
    await record("omega.cycle.done", {
      cycle,
      started,
      exitCode: outcome.exitCode,
      summaryHash: outcome.summaryHash ?? null,
    });
    if (cycle < cycles && intervalMs > 0) await sleep(intervalMs);
  }
  const end = await record("omega.run.done", { cycles });
  return { results, finalHash: end.hash };
}

function runOmegaCycle(omegaBin, cycle) {
  return new Promise((resolve) => {
    const child = spawn(
      omegaBin,
      [
        "subagent", "run",
        "--command", "node",
        "--arg", "src/worker.js",
        "--task", `night crew cycle ${cycle}: watcher, triager, fixer, reporter`,
        "--json",
      ],
      {
        env: {
          ...process.env,
          OMEGA_TELEMETRY: "0",
          DO_NOT_TRACK: "1",
        },
      },
    );
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", (e) => resolve({ cycle, exitCode: -1, error: String(e) }));
    child.on("close", (code) => {
      const match = out.match(/summaryHash\\?":\\?"([a-f0-9]{64})/);
      resolve({
        cycle,
        exitCode: code,
        summaryHash: match ? match[1] : null,
        tail: (out + err).slice(-500),
      });
    });
  });
}

if (process.argv[1]?.endsWith("omega-runner.js")) {
  const cycles = Number(process.env.CREW_CYCLES ?? 1);
  const intervalMs = Number(process.env.CREW_INTERVAL_MS ?? 0);
  const statePath = process.env.OMEGA_STATE ?? "runs/omega-state.json";
  const logPath = process.env.OMEGA_LOG ?? "runs/omega.log";
  const { finalHash } = await runOmegaCrew({ cycles, intervalMs, statePath, logPath });
  console.log(`Omega crew run done. Final log hash: ${finalHash}`);
}
