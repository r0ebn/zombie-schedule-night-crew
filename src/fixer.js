const DEFAULT_STOP_BOUND_DAYS = 30;

export function applySafeRepair(inventory, finding) {
  if (!finding || typeof finding !== 'object') {
    throw new Error('Invalid finding: expected an object');
  }

  if (finding.kind !== 'zombie' && finding.kind !== 'missing-stop-bound') {
    throw new Error(`Unsupported finding kind for auto-repair: ${finding.kind}`);
  }

  const copy = structuredClone(inventory);
  const schedule = copy.schedules.find((s) => s.id === finding.scheduleId);
  if (!schedule) {
    throw new Error(`Schedule not found: ${finding.scheduleId}`);
  }

  if (finding.kind === 'zombie') {
    if (!schedule.enabled) {
      return {
        inventory: copy,
        detail: `already repaired: ${schedule.id} is already disabled`,
      };
    }
    schedule.enabled = false;
    return {
      inventory: copy,
      detail: `disabled zombie schedule ${schedule.id} (enabled=false)`,
    };
  }

  if (schedule.stopBoundDays !== null && schedule.stopBoundDays !== undefined) {
    return {
      inventory: copy,
      detail: `already repaired: ${schedule.id} already has stopBoundDays=${schedule.stopBoundDays}`,
    };
  }
  schedule.stopBoundDays = DEFAULT_STOP_BOUND_DAYS;
  return {
    inventory: copy,
    detail: `set stopBoundDays=${DEFAULT_STOP_BOUND_DAYS} on ${schedule.id}`,
  };
}
