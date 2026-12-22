export function canExport(session, workspace) {
  return session.cachedPlan === 'Pro';
}
