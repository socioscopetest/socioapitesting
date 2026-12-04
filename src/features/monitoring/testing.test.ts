import { describe, expect, it } from 'vitest';
import { buildSearchUrl } from './data';
import { implementedEndpointRegistry, runLocalTestSuite, validateTestInput } from './testing';

describe('SocioAPI endpoint test registry', () => {
  it('contains the currently integrated endpoint routes without claiming full docs coverage', () => {
    expect(implementedEndpointRegistry.length).toBeGreaterThanOrEqual(30);
    expect(implementedEndpointRegistry.every(item => item.coverage === 'implemented-unverified-docs')).toBe(true);
  });
});

describe('SocioAPI negative input validation', () => {
  it('passes the local negative test suite', () => {
    const results = runLocalTestSuite();
    expect(results.length).toBeGreaterThanOrEqual(10);
    expect(results.filter(result => !result.passed)).toEqual([]);
  });

  it('rejects malformed cross-platform reply URLs', () => {
    expect(validateTestInput('twitter','request_reply',{url:'https://tiktok.com/@a/video/1'}).length).toBeGreaterThan(0);
  });

  it('rejects oversized parameter values', () => {
    expect(validateTestInput('instagram','request_post',{keyword:'x'.repeat(501)}).join(' ')).toContain('500');
  });
});

describe('SocioAPI positive request construction', () => {
  it('builds a safe Instagram search URL with the expected path and query', () => {
    const url = buildSearchUrl('https://api.socioapi.com','instagram','search_post',{keyword:'uji positif',page:'1'});
    expect(url.pathname).toBe('/api/v1/events/instagram/search');
    expect(url.searchParams.get('keyword')).toBe('uji positif');
    expect(url.searchParams.get('page')).toBe('1');
  });
});
