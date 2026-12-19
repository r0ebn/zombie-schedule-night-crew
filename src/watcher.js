import { createHash } from 'node:crypto';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function makeFinding(scheduleId, kind, evidence) {
  const risk =
    kind === 'zombie' ? 'high' : kind === 'stale-heartbeat' ? 'medium' : 'low';
  const idempotencyKey = createHash('sha256')
    .update(scheduleId + kind + evidence)
    .digest('hex');

  return {
    id: `${scheduleId}:${kind}`,
    scheduleId,
    kind,
    evidence,
    risk,
    idempotencyKey,
  };
}

export function checkSchedules(inventory, now = new Date()) {
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const findings = [];

  for (const schedule of inventory.schedules) {
    if (schedule.enabled && schedule.endDate) {
      const endTime = new Date(schedule.endDate).getTime();
      if (endTime < nowTime) {
        findings.push(
          makeFinding(
            schedule.id,
            'zombie',
            `Schedule is enabled past endDate ${schedule.endDate}`
          )
        );
      }
    }

    if (schedule.owner === null || schedule.owner === undefined || schedule.owner.trim() === '') {
      findings.push(
        makeFinding(schedule.id, 'missing-owner', 'Schedule has no owner assigned')
      );
    }

    if (schedule.stopBoundDays === null || schedule.stopBoundDays === undefined) {
      findings.push(
        makeFinding(schedule.id, 'missing-stop-bound', 'Schedule has no stopBoundDays configured')
      );
    }

    if (schedule.enabled && schedule.heartbeatAt) {
      const heartbeatTime = new Date(schedule.heartbeatAt).getTime();
      if (nowTime - heartbeatTime > TWENTY_FOUR_HOURS_MS) {
        findings.push(
          makeFinding(
            schedule.id,
            'stale-heartbeat',
            `Last heartbeatAt ${schedule.heartbeatAt} is older than 24 hours`
          )
        );
      }
    }
  }

  return findings;
}
