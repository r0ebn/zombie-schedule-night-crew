export function triage(finding) {
  switch (finding.kind) {
    case 'zombie':
      return {
        action: 'auto-repair',
        reason: 'Enabled schedule is past its endDate and can be safely disabled',
      };
    case 'missing-stop-bound':
      return {
        action: 'auto-repair',
        reason: 'Missing stopBoundDays can be populated with a safe default',
      };
    case 'missing-owner':
      return {
        action: 'human',
        reason: 'Assigning a schedule owner requires human decision',
      };
    case 'stale-heartbeat':
      return {
        action: 'human',
        reason: 'Stale heartbeat requires human investigation of runner health',
      };
    default:
      return {
        action: 'human',
        reason: `Unknown finding kind: ${finding.kind}`,
      };
  }
}
