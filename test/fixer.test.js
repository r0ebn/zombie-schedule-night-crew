import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applySafeRepair } from '../src/fixer.js';

function makeInventory() {
  return {
    schedules: [
      {
        id: 'comp-promo-2026',
        name: 'Winter Competition Schedule',
        enabled: true,
        owner: 'growth-team',
        cron: '0 9 * * *',
        endDate: '2026-12-18',
        heartbeatAt: '2026-12-19',
        stopBoundDays: 30,
      },
      {
        id: 'unbounded-cleanup',
        name: 'Unbounded Cleanup Job',
        enabled: true,
        owner: 'platform-team',
        cron: '0 3 * * *',
        endDate: '2027-06-01',
        heartbeatAt: '2026-12-19',
        stopBoundDays: null,
      },
    ],
  };
}

describe('fixer', () => {
  it('disables a zombie schedule without mutating input', () => {
    const input = makeInventory();
    const snapshot = structuredClone(input);

    const { inventory, detail } = applySafeRepair(input, {
      id: 'comp-promo-2026:zombie',
      scheduleId: 'comp-promo-2026',
      kind: 'zombie',
    });

    const target = inventory.schedules.find((s) => s.id === 'comp-promo-2026');
    assert.equal(target.enabled, false);
    assert.match(detail, /disabled/i);
    assert.deepEqual(input, snapshot);
  });

  it('sets default stopBoundDays=30 when null without mutating input', () => {
    const input = makeInventory();
    const snapshot = structuredClone(input);

    const { inventory, detail } = applySafeRepair(input, {
      id: 'unbounded-cleanup:missing-stop-bound',
      scheduleId: 'unbounded-cleanup',
      kind: 'missing-stop-bound',
    });

    const target = inventory.schedules.find((s) => s.id === 'unbounded-cleanup');
    assert.equal(target.stopBoundDays, 30);
    assert.match(detail, /stopBoundDays=30/);
    assert.deepEqual(input, snapshot);
  });

  it('sets default stopBoundDays=30 when undefined', () => {
    const input = makeInventory();
    delete input.schedules[1].stopBoundDays;

    const { inventory, detail } = applySafeRepair(input, {
      id: 'unbounded-cleanup:missing-stop-bound',
      scheduleId: 'unbounded-cleanup',
      kind: 'missing-stop-bound',
    });

    const target = inventory.schedules.find((s) => s.id === 'unbounded-cleanup');
    assert.equal(target.stopBoundDays, 30);
    assert.match(detail, /stopBoundDays=30/);
    assert.equal('stopBoundDays' in input.schedules[1], false);
  });

  it('is idempotent when applied twice for zombie', () => {
    const input = makeInventory();
    const finding = {
      id: 'comp-promo-2026:zombie',
      scheduleId: 'comp-promo-2026',
      kind: 'zombie',
    };

    const first = applySafeRepair(input, finding);
    const second = applySafeRepair(first.inventory, finding);

    assert.deepEqual(second.inventory, first.inventory);
    assert.match(second.detail, /already repaired/i);
  });

  it('is idempotent when applied twice for missing-stop-bound', () => {
    const input = makeInventory();
    const finding = {
      id: 'unbounded-cleanup:missing-stop-bound',
      scheduleId: 'unbounded-cleanup',
      kind: 'missing-stop-bound',
    };

    const first = applySafeRepair(input, finding);
    const second = applySafeRepair(first.inventory, finding);

    assert.deepEqual(second.inventory, first.inventory);
    assert.match(second.detail, /already repaired/i);
  });

  it('preserves existing stopBoundDays including 0', () => {
    const input = makeInventory();
    input.schedules[1].stopBoundDays = 0;

    const { inventory, detail } = applySafeRepair(input, {
      id: 'unbounded-cleanup:missing-stop-bound',
      scheduleId: 'unbounded-cleanup',
      kind: 'missing-stop-bound',
    });

    const target = inventory.schedules.find((s) => s.id === 'unbounded-cleanup');
    assert.equal(target.stopBoundDays, 0);
    assert.match(detail, /already repaired/i);
  });

  it('throws for unsupported finding kinds', () => {
    const input = makeInventory();

    for (const kind of ['missing-owner', 'stale-heartbeat', 'unknown-kind']) {
      assert.throws(
        () => applySafeRepair(input, { id: `x:${kind}`, scheduleId: 'comp-promo-2026', kind }),
        /Unsupported finding kind/
      );
    }
  });

  it('throws when the target schedule is missing', () => {
    const input = makeInventory();

    assert.throws(
      () => applySafeRepair(input, { id: 'missing:zombie', scheduleId: 'does-not-exist', kind: 'zombie' }),
      /Schedule not found/
    );
  });
});
