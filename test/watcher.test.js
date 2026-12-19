import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkSchedules } from '../src/watcher.js';

const NOW = new Date('2026-12-20T00:00:00Z');

const HEALTHY = {
  id: 'healthy-1',
  name: 'Healthy Schedule',
  enabled: true,
  owner: 'team',
  cron: '0 1 * * *',
  endDate: '2027-06-01',
  heartbeatAt: '2026-12-19T12:00:00Z',
  stopBoundDays: 90,
};

describe('watcher', () => {
  it('returns no findings for a healthy schedule', () => {
    const findings = checkSchedules({ schedules: [HEALTHY] }, NOW);
    assert.deepEqual(findings, []);
  });

  it('detects zombie finding', () => {
    const findings = checkSchedules(
      { schedules: [{ ...HEALTHY, id: 'z1', endDate: '2026-12-18' }] },
      NOW
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'zombie');
    assert.equal(findings[0].risk, 'high');
  });

  it('detects missing-owner finding', () => {
    const findings = checkSchedules(
      { schedules: [{ ...HEALTHY, id: 'o1', owner: null }] },
      NOW
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'missing-owner');
    assert.equal(findings[0].risk, 'low');
  });

  it('detects missing-stop-bound finding', () => {
    const findings = checkSchedules(
      { schedules: [{ ...HEALTHY, id: 's1', stopBoundDays: null }] },
      NOW
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'missing-stop-bound');
    assert.equal(findings[0].risk, 'low');
  });

  it('detects stale-heartbeat finding', () => {
    const findings = checkSchedules(
      { schedules: [{ ...HEALTHY, id: 'h1', heartbeatAt: '2026-12-10T00:00:00Z' }] },
      NOW
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0].kind, 'stale-heartbeat');
    assert.equal(findings[0].risk, 'medium');
  });

  it('produces a stable idempotencyKey across runs', () => {
    const inv = { schedules: [{ ...HEALTHY, id: 'z1', endDate: '2026-12-18' }] };
    const first = checkSchedules(inv, NOW);
    const second = checkSchedules(inv, NOW);
    assert.equal(first[0].idempotencyKey, second[0].idempotencyKey);
  });
});
