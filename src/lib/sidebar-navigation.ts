export type DashboardSidebarSelection = {
  platform: string;
  action: string;
  coreBroadcastMode?: boolean;
  statusCheckMode?: boolean;
};

/**
 * A single navigation key drives every selected state in the sidebar.
 * Parent keys are active for their selected descendants, while siblings remain neutral.
 */
export function getDashboardSidebarKey(selection: DashboardSidebarSelection): string {
  if (selection.statusCheckMode) return 'route:/:status-check';
  if (selection.coreBroadcastMode && selection.platform === 'core') {
    return 'route:/:platform:core:action:broadcast';
  }
  return `route:/:platform:${selection.platform}:action:${selection.action}`;
}

export function getRouteSidebarKey(pathname: string): string {
  const normalized = pathname.replace(/\\/+$/, '') || '/';
  const routes = [
    '/', '/saved-searches', '/custom-tools', '/api-testing', '/daily-digest',
    '/digest-builder', '/digest-data', '/docs', '/radio-station-list', '/tv-station-list',
  ];
  const route = routes
    .filter(candidate => candidate === '/' ? normalized === '/' : normalized === candidate || normalized.startsWith(candidate + '/'))
    .sort((a, b) => b.length - a.length)[0] ?? normalized;
  return `route:${route}`;
}

export function isSidebarItemActive(activeKey: string, itemKey: string): boolean {
  return activeKey === itemKey || activeKey.startsWith(itemKey + ':');
}
