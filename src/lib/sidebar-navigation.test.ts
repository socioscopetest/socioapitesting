import { describe, expect, it } from 'vitest';
import {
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
});
