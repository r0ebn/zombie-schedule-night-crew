import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadInventory, resolveInventoryPath, validateInventory } from '../src/inventory.js';

describe('inventory', () => {
  it('loads and validates a valid inventory file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'inventory-test-'));
    try {
      const file = join(dir, 'inventory.json');
      const data = {
        schedules: [
          {
            id: 'sched-1',
            name: 'Daily Job',
            enabled: true,
            owner: 'platform',
            cron: '0 0 * * *',
            endDate: '2027-01-01',
            heartbeatAt: '2026-12-19',
            stopBoundDays: 30,
          },
        ],
      };
      await writeFile(file, JSON.stringify(data), 'utf8');
      const loaded = await loadInventory(file, dir);
      assert.deepEqual(loaded, data);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects non-object root', () => {
    assert.throws(() => validateInventory(null), /expected an object/);
    assert.throws(() => validateInventory([]), /expected an object/);
  });

  it('rejects missing schedules array', () => {
    assert.throws(() => validateInventory({}), /schedules must be an array/);
  });

  it('rejects invalid schedule fields', () => {
    assert.throws(
      () => validateInventory({ schedules: [{ id: '', name: 'A', enabled: true }] }),
      /id must be a non-empty string/
    );
    assert.throws(
      () => validateInventory({ schedules: [{ id: 'a', name: '', enabled: true }] }),
      /name must be a non-empty string/
    );
    assert.throws(
      () => validateInventory({ schedules: [{ id: 'a', name: 'A', enabled: 'yes' }] }),
      /enabled must be a boolean/
    );
    assert.throws(
      () => validateInventory({ schedules: [{ id: 'a', name: 'A', enabled: true, owner: 123 }] }),
      /owner must be a string or null/
    );
    assert.throws(
      () =>
        validateInventory({
          schedules: [{ id: 'a', name: 'A', enabled: true, stopBoundDays: '30' }],
        }),
      /stopBoundDays must be a number or null/
    );
  });
  it('rejects traversal outside workspace', () => {
    assert.throws(() => resolveInventoryPath('../secret.json', '/tmp/ws'), /outside the workspace/);
    assert.throws(() => resolveInventoryPath('notes.txt', '/tmp/ws'), /\.json/);
    assert.equal(resolveInventoryPath('sample/inventory.json', '/tmp/ws'), '/tmp/ws/sample/inventory.json');
  });
});
