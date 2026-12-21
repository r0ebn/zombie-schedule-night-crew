# Repair loop and pull-plug evidence, Monday 21 December 2026

## One full repair loop

- Watcher finding: `comp-promo-2026:zombie`, enabled past endDate 2026-12-18.
  Second safe finding: `unbounded-cleanup:missing-stop-bound`.
- Triager decision: auto-repair for both. Held for human with written
  reasons: `orphan-report-sync:missing-owner` (assigning an owner is a
  human decision) and `stale-billing-export:stale-heartbeat` (runner
  health needs human investigation). The held state is the red path: it is
  reported, never silently repaired.
- Fixer handed the repair to Tirion on branch `repair/zombie-fixer`.
  Tirion ran on gemini-helium free tier, 8 model requests, $0.00, and wrote
  `src/fixer.js` (idempotent safe repair: disable zombie, add
  stopBoundDays=30, input never mutated), the crew wiring that applies
  repairs to `runs/inventory.repaired.json` (sample data is never
  modified), Omega runner env paths, and `test/fixer.test.js`. Tirion hit
  its per-turn request limit before updating two stale tests; Muse
  updated those tests and the checkpoint fix below, disclosed here.
- Local tests: 29 pass, 0 fail.
- Pull request #1, SonarQube quality gate green on the PR head
  (SonarCloud Code Analysis and the CI sonar job both success), then
  merged to main as 712f49d. Nothing merged before the gate was green.

## Pull-plug rehearsal, mid-repair

First rehearsal found a real defect: the checkpoint was only saved after
the fixer returned, so a SIGKILL mid-repair made the restart repeat the
repair and broke the hash chain. Fix merged in the same PR: checkpoint
saved after every log line, `fixer.start` records a pending idempotency
key before the impactful step, and a restart re-checks the idempotent
repair instead of repeating its effect.

Rerun evidence: SIGKILL after the zombie repair effect, checkpoint on
disk held step 3 with the pending key and the chain head. Restart
reported "resumed after restart, repair re-checked idempotently, no
duplicate effect", the repaired inventory shows comp-promo-2026 disabled
exactly once and unbounded-cleanup stopBoundDays=30, and the hash chain
verified over 17 entries ending
57e345fb7ba5096fb5949cb837c0667e4e3fc9f4df2c9e061d70b54dcecb036c.

## Code freeze and the six hour run

Code is frozen at the merge above plus this evidence note. The official
six hour unattended run starts Monday 21 December 2026 22:00 WITA and
ends Tuesday 04:00 WITA: 25 Omega cycles 15 minutes apart, hash chained
log at runs/night-2026-12-21-omega.log with the crew log alongside. No
six hour claim is made until that log exists.
