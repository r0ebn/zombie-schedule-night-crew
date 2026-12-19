import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export function resolveInventoryPath(path, baseDir = process.cwd()) {
  const base = resolve(baseDir);
  const target = resolve(base, path);
  if (target !== base && !target.startsWith(base + sep)) {
    throw new Error('Invalid inventory path: outside the workspace');
  }
  if (!target.endsWith('.json')) {
    throw new Error('Invalid inventory path: expected a .json file');
  }
  return target;
}

export async function loadInventory(path, baseDir = process.cwd()) {
  const raw = await readFile(resolveInventoryPath(path, baseDir), 'utf8');
  const data = JSON.parse(raw);
  return validateInventory(data);
}

export function validateInventory(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid inventory: expected an object');
  }
  if (!Array.isArray(data.schedules)) {
    throw new Error('Invalid inventory: schedules must be an array');
  }

  for (let i = 0; i < data.schedules.length; i++) {
    const s = data.schedules[i];
    if (!s || typeof s !== 'object' || Array.isArray(s)) {
      throw new Error(`Invalid schedule at index ${i}: expected an object`);
    }
    if (typeof s.id !== 'string' || s.id.length === 0) {
      throw new Error(`Invalid schedule at index ${i}: id must be a non-empty string`);
    }
    if (typeof s.name !== 'string' || s.name.length === 0) {
      throw new Error(`Invalid schedule at index ${i}: name must be a non-empty string`);
    }
    if (typeof s.enabled !== 'boolean') {
      throw new Error(`Invalid schedule "${s.id}": enabled must be a boolean`);
    }
    for (const field of ['owner', 'cron', 'endDate', 'heartbeatAt']) {
      if (s[field] !== null && s[field] !== undefined && typeof s[field] !== 'string') {
        throw new Error(`Invalid schedule "${s.id}": ${field} must be a string or null`);
      }
    }
    if (s.stopBoundDays !== null && s.stopBoundDays !== undefined && typeof s.stopBoundDays !== 'number') {
      throw new Error(`Invalid schedule "${s.id}": stopBoundDays must be a number or null`);
    }
  }

  return data;
}
