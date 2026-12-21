import { Activity, Bookmark, Wrench, FlaskConical, FileText, Database, Newspaper } from 'lucide-react';

export const PRIMARY_SIDEBAR_ITEMS = [
  { to: '/', label: 'Dashboard', icon: Activity },
  { to: '/saved-searches', label: 'Saved searches', icon: Bookmark },
  { to: '/custom-tools', label: 'Custom Tools', icon: Wrench },
  { to: '/api-testing', label: 'SocioAPI Testing Lab', icon: FlaskConical },
] as const;

export const DAILY_DIGEST_ITEMS = [
  { to: '/daily-digest', label: 'SocioAPI News Discovery', icon: Newspaper },
  { to: '/digest-builder', label: 'Digest Builder', icon: FileText },
  { to: '/digest-data', label: 'Digest Data', icon: Database },
] as const;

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
  const normalized = pathname.replace(/\/+$/, '') || '/';
  // The research workspace is a child workspace of Custom Tools, so keep its
  // parent navigation item selected just like other nested Custom Tools routes.
  if (normalized === '/custom-tools-research' || normalized.startsWith('/custom-tools-research/') || normalized === '/kol-database' || normalized.startsWith('/kol-database/')) {
    return 'route:/custom-tools';
  }
  const routes = [...PRIMARY_SIDEBAR_ITEMS.map(item => item.to), ...DAILY_DIGEST_ITEMS.map(item => item.to), '/docs', '/radio-station-list', '/tv-station-list', '/account'];
  const route = routes
    .filter(candidate => candidate === '/' ? normalized === '/' : normalized === candidate || normalized.startsWith(candidate + '/'))
    .sort((a, b) => b.length - a.length)[0] ?? normalized;
  return `route:${route}`;
}

export function isSidebarItemActive(activeKey: string, itemKey: string): boolean {
  return activeKey === itemKey || activeKey.startsWith(itemKey + ':');
}
