import { describe, expect, it } from 'vitest';
import {
  PRIMARY_SIDEBAR_ITEMS,
  DAILY_DIGEST_ITEMS,
  getDashboardSidebarKey,
  getRouteSidebarKey,
  isSidebarItemActive,
} from './sidebar-navigation';

describe('central sidebar navigation state', () => {
  it('selects one route key and supports nested route paths', () => {
    const key = getRouteSidebarKey('/digest-builder/edition/123/');
    expect(key).toBe('route:/digest-builder');
    expect(isSidebarItemActive(key, 'route:/digest-builder')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/daily-digest')).toBe(false);
  });

  it('keeps Dashboard as the parent while selecting only one platform and action', () => {
    const key = getDashboardSidebarKey({
      platform: 'instagram',
      action: 'search_profile',
    });
    expect(isSidebarItemActive(key, 'route:/')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:instagram')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:instagram:action:search_profile')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:facebook')).toBe(false);
    expect(isSidebarItemActive(key, 'route:/:platform:instagram:action:search_post')).toBe(false);
  });

  it('makes status-check the sole selected dashboard submenu', () => {
    const key = getDashboardSidebarKey({
      platform: 'tiktok',
      action: 'search_post',
      statusCheckMode: true,
    });
    expect(isSidebarItemActive(key, 'route:/')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:status-check')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:tiktok')).toBe(false);
  });

  it('selects the broadcast mode rather than a stale Core action', () => {
    const key = getDashboardSidebarKey({
      platform: 'core',
      action: 'search_post',
      coreBroadcastMode: true,
    });
    expect(isSidebarItemActive(key, 'route:/:platform:core')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:core:action:broadcast')).toBe(true);
    expect(isSidebarItemActive(key, 'route:/:platform:core:action:search_post')).toBe(false);
  });
  it('selects exactly the current primary page after navigation', () => {
    for (const selected of PRIMARY_SIDEBAR_ITEMS) {
      const key = getRouteSidebarKey(selected.to);
      const active = PRIMARY_SIDEBAR_ITEMS.filter(item => isSidebarItemActive(key, `route:${item.to}`));
      expect(active.map(item => item.to)).toEqual([selected.to]);
    }
  });

  it('groups all digest pages under the Daily Digest navigation parent', () => {
    for (const item of DAILY_DIGEST_ITEMS) {
      const key = getRouteSidebarKey(item.to);
      expect(isSidebarItemActive(key, `route:${item.to}`)).toBe(true);
      expect(DAILY_DIGEST_ITEMS.some(candidate => isSidebarItemActive(key, `route:${candidate.to}`))).toBe(true);
      expect(isSidebarItemActive(key, 'route:/custom-tools')).toBe(false);
    }
    expect(DAILY_DIGEST_ITEMS.map(item => item.label)).toEqual([
      'SocioAPI News Discovery', 'Digest Builder', 'Digest Data',
    ]);
  });

  it('keeps station lists and documentation separate from Dashboard', () => {
    for (const path of ['/tv-station-list', '/radio-station-list', '/docs']) {
      const key = getRouteSidebarKey(path);
      expect(isSidebarItemActive(key, `route:${path}`)).toBe(true);
      expect(isSidebarItemActive(key, 'route:/')).toBe(false);
    }
  });

  it('selects the Custom Tools parent for its research workspace', () => {
    expect(getRouteSidebarKey('/custom-tools-research')).toBe('route:/custom-tools');
    expect(isSidebarItemActive(getRouteSidebarKey('/custom-tools-research'), 'route:/')).toBe(false);
  });

});
