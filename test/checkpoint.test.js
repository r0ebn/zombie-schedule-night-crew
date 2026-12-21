import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Checkpoint } from '../src/checkpoint.js';

describe('checkpoint', () => {
  it('loads defaults when file is missing and persists state on save', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'checkpoint-test-'));
    try {
      const file = join(dir, 'state.json');
      const cp = new Checkpoint(file);
      const initial = await cp.load();
      assert.deepEqual(initial, { step: 0, done: [], pending: [], lastHash: 'genesis' });

      assert.equal(cp.isDone('task-1'), false);
      cp.markDone('task-1');
      assert.equal(cp.isDone('task-1'), true);
      assert.equal(cp.nextStep(), 1);
      await cp.save();

      const reloaded = new Checkpoint(file);
      const state = await reloaded.load();
      assert.equal(state.step, 1);
      assert.equal(reloaded.isDone('task-1'), true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('chains hashes in appendLog', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'checkpoint-hash-'));
    try {
      const cp = new Checkpoint(join(dir, 'state.json'));
      await cp.load();
      cp.nextStep();

      const entry1 = { action: 'disable', id: 'z1' };
      const log1 = cp.appendLog(entry1);
      const expectedHash1 = createHash('sha256')
        .update('genesis' + JSON.stringify(entry1))
        .digest('hex');

      assert.equal(log1.prevHash, 'genesis');
      assert.equal(log1.hash, expectedHash1);
      assert.equal(log1.step, 1);
      assert.equal(log1.action, 'disable');
      assert.ok(log1.ts);

      const entry2 = { action: 'skip', id: 'o1' };
      const log2 = cp.appendLog(entry2);
      const expectedHash2 = createHash('sha256')
        .update(expectedHash1 + JSON.stringify(entry2))
        .digest('hex');

      assert.equal(log2.prevHash, expectedHash1);
      assert.equal(log2.hash, expectedHash2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
