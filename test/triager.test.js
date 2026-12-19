import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { triage } from '../src/triager.js';

describe('triager', () => {
  it('returns auto-repair for zombie and missing-stop-bound', () => {
    assert.equal(triage({ kind: 'zombie' }).action, 'auto-repair');
    assert.equal(triage({ kind: 'missing-stop-bound' }).action, 'auto-repair');
  });

  it('returns human for missing-owner, stale-heartbeat, and unknown kinds', () => {
    assert.equal(triage({ kind: 'missing-owner' }).action, 'human');
    assert.equal(triage({ kind: 'stale-heartbeat' }).action, 'human');
    assert.equal(triage({ kind: 'something-else' }).action, 'human');
  });
});
