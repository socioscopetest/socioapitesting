import { describe, expect, it } from 'vitest';
import { parseDigestPublishedDate } from './date-window';

describe('Daily Digest publication date parsing', () => {
  it('interprets Unix timestamps in seconds', () => {
    expect(parseDigestPublishedDate(1796486400)?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });

  it('preserves Unix timestamps in milliseconds', () => {
    expect(parseDigestPublishedDate(1796486400000)?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });

  it('accepts ISO date strings and numeric timestamp strings', () => {
    expect(parseDigestPublishedDate('2026-12-05T00:00:00.000Z')?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
    expect(parseDigestPublishedDate('1796486400')?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });

  it('returns null for missing or invalid values', () => {
    expect(parseDigestPublishedDate(null)).toBeNull();
    expect(parseDigestPublishedDate('not-a-date')).toBeNull();
    expect(parseDigestPublishedDate(Number.NaN)).toBeNull();
  });
});
