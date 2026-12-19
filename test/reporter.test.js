import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { morningReport } from '../src/reporter.js';

describe('reporter', () => {
  it('renders all sections, cost, links, and appends valid summaryHash', () => {
    const { markdown, summaryHash } = morningReport({
      fixed: [{ id: 'z1', reason: 'Disabled past endDate' }],
      held: [{ id: 'o1', reason: 'Needs owner' }],
      failed: [{ id: 'f1', reason: 'API timeout' }],
      skipped: [{ id: 's1', reason: 'Already done' }],
      costUsd: 1.25,
      links: { runbook: 'https://example.com/runbook' },
    });

    assert.match(markdown, /^# Morning Report/m);
    assert.match(markdown, /## Fixed/);
    assert.match(markdown, /z1 — Disabled past endDate/);
    assert.match(markdown, /## Held for human/);
    assert.match(markdown, /o1 — Needs owner/);
    assert.match(markdown, /## Failed/);
    assert.match(markdown, /f1 — API timeout/);
    assert.match(markdown, /## Skipped/);
    assert.match(markdown, /s1 — Already done/);
    assert.match(markdown, /Cost: \$1\.25/);
    assert.match(markdown, /runbook: https:\/\/example\.com\/runbook/);

    const marker = `\n\nSummary hash: ${summaryHash}`;
    assert.ok(markdown.endsWith(marker));
    const body = markdown.slice(0, -marker.length);
    const expectedHash = createHash('sha256').update(body).digest('hex');
    assert.equal(summaryHash, expectedHash);
  });
});
