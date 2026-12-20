import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runOmegaCrew } from "../src/omega-runner.js";

describe("omega runner", () => {
  it("runs cycles through Omega subagent and keeps a hash chain", async () => {
    const dir = await mkdtemp(join(tmpdir(), "omega-runner-"));
    try {
      const fakeOmega = join(dir, "omega");
      await writeFile(
        fakeOmega,
        '#!/bin/sh\necho \'{"summaryHash":"' + "a".repeat(64) + '"}\'\n',
        "utf8",
      );
      await chmod(fakeOmega, 0o755);
      const logPath = join(dir, "omega.log");
      const { results, finalHash } = await runOmegaCrew({
        cycles: 2,
        statePath: join(dir, "state.json"),
        logPath,
        omegaBin: fakeOmega,
      });
      assert.equal(results.length, 2);
      assert.equal(results[0].exitCode, 0);
      assert.equal(results[0].summaryHash, "a".repeat(64));
      const lines = (await readFile(logPath, "utf8")).trim().split("\n").map(JSON.parse);
      assert.equal(lines.at(-1).hash, finalHash);
      for (let i = 1; i < lines.length; i++) {
        assert.equal(lines[i].prevHash, lines[i - 1].hash);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
