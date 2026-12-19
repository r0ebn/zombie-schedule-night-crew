import { createHash } from 'node:crypto';

function formatItem(item) {
  if (typeof item === 'string') {
    return `- ${item}`;
  }
  const label = item.id || item.scheduleId || item.name || 'item';
  const reason = item.reason ? ` — ${item.reason}` : '';
  return `- ${label}${reason}`;
}

function formatSection(title, items) {
  if (items.length === 0) {
    return `## ${title}\n- None`;
  }
  return `## ${title}\n${items.map(formatItem).join('\n')}`;
}

export function morningReport({
  fixed = [],
  held = [],
  failed = [],
  skipped = [],
  costUsd = 0,
  links = {},
} = {}) {
  const linkEntries = Object.entries(links);
  const linksSection =
    linkEntries.length === 0
      ? '## Links\n- None'
      : `## Links\n${linkEntries.map(([name, url]) => `- ${name}: ${url}`).join('\n')}`;

  const body = [
    '# Morning Report',
    formatSection('Fixed', fixed),
    formatSection('Held for human', held),
    formatSection('Failed', failed),
    formatSection('Skipped', skipped),
    `Cost: $${Number(costUsd).toFixed(2)}`,
    linksSection,
  ].join('\n\n');

  const summaryHash = createHash('sha256').update(body).digest('hex');
  const markdown = `${body}\n\nSummary hash: ${summaryHash}`;

  return { markdown, summaryHash };
}
