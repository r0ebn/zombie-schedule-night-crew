# Zombie Schedule Night Crew

You sleep. The crew finds the schedule that should be dead, hands the repair to Tirion, and merges only when SonarQube passes. Your morning report contains only the decisions a human still owes.

## The problem

Competitions end, campaigns finish, owners leave. Their schedules keep running: burning quota, writing state nobody reads, and hiding the one failure that matters. A zombie schedule is enabled work whose reason to exist has already ended.

## The crew

- **Watcher** checks the schedule inventory every cycle: past end date but still enabled, missing owner, missing stop bound, stale heartbeat. Every finding carries evidence, risk, and an idempotency key.
- **Triager** separates safe auto-repair from human decisions. Disabling a zombie and adding a stop bound are safe. Deleting work or guessing an owner is not.
- **Fixer** hands every code change to Tirion as a repair worker on a branch. Nothing merges until tests pass and the SonarQube quality gate is green.
- **Reporter** writes an honest morning report: fixed, held, failed, and skipped with reasons, model cost, links, and a summary hash that matches the run log.

Omega runs the crew with checkpointed handovers, so a pulled plug mid-repair resumes from the last saved step without repeating finished work or opening a duplicate pull request.

## Run it

```bash
npm test
npm start
```

## Sample data, honestly disclosed

`sample/inventory.json` contains planted deviations used as open test data: one zombie competition schedule past its end date, one schedule without an owner, one without a stop bound, one with a stale heartbeat, and one healthy schedule. They are fixtures, not production data. No production schedules, tokens, or personal data are in this repo.

## Evidence status

Repair loop proven 21 Dec 2026: Tirion wrote the safe fixer on a branch, 29 tests passed, the SonarQube quality gate on pull request #1 was green, then it merged. Pull-plug rehearsal the same day killed the crew mid-repair; the restart resumed from the pending checkpoint with no duplicate effect and an intact hash chain. Detail in `runs/repair-loop-2026-12-21.md`. Overnight run, disclosed honestly: on 22 to 23 Dec 2026 the crew completed 16 of 25 Omega cycles across 3 watchdog restarts, then the runner died silently at 03:08 WITA. The hash chain stayed intact and no repair was duplicated after any restart. We do not claim a full six hour unattended run. The real logs are `runs/night-2026-12-21-omega.log` (Monday, 2 cycles, runner died) and `runs/night-2026-12-22-omega.log` (Tuesday, 16 of 25 cycles), committed exactly as written.

## Tools

Tirion is the main build tool and the repair worker. Omega is the agent runtime. SonarQube Cloud gates every merge. Other AI tools used: Muse for orchestration and documentation.

## License

MIT
