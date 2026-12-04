import { describe, expect, it } from 'vitest';
import { buildSearchUrl } from './data';
import { implementedEndpointRegistry, inspectApiResponse, runHttpNegativeSuite, runLocalTestSuite, runPositiveContractSuite, validateTestInput } from './testing';

describe('SocioAPI endpoint test registry', () => {
  it('contains the currently integrated endpoint routes without claiming full docs coverage', () => {
    expect(implementedEndpointRegistry.length).toBeGreaterThanOrEqual(30);
    expect(implementedEndpointRegistry.every(item => item.coverage === 'implemented-unverified-docs')).toBe(true);
  });
});

describe('SocioAPI local negative input validation', () => {
  it('passes the local negative input suite', () => {
    expect(runLocalTestSuite().filter(result => !result.passed)).toEqual([]);
  });
  it('rejects malformed cross-platform reply URLs', () => {
    expect(validateTestInput('twitter','request_reply',{url:'https://tiktok.com/@a/video/1'}).length).toBeGreaterThan(0);
  });
  it('rejects oversized parameter values', () => {
    expect(validateTestInput('instagram','request_post',{keyword:'x'.repeat(501)}).join(' ')).toContain('500');
  });
});

describe('SocioAPI simulated HTTP negative tests', () => {
  it('recognizes all expected HTTP error classes without network calls', () => {
    expect(runHttpNegativeSuite().filter(result => !result.passed)).toEqual([]);
    expect(runHttpNegativeSuite()).toHaveLength(10);
  });
  it('fails malformed JSON even when HTTP status is 200', () => {
    expect(inspectApiResponse({httpStatus:200,bodyText:'not-json',persistenceSaved:false}).severity).toBe('fail');
  });
  it('fails persistence check even when upstream returns HTTP 200', () => {
    const report=inspectApiResponse({httpStatus:200,bodyText:JSON.stringify({status:'success',data:[{}]}),persistenceSaved:false});
    expect(report.severity).toBe('fail');
    expect(report.checks.find(check=>check.id==='persistence')?.severity).toBe('fail');
  });
  it('does not treat empty data or unknown billing as full success', () => {
    const report=inspectApiResponse({httpStatus:200,bodyText:JSON.stringify({status:'success',data:[]}),persistenceSaved:true});
    expect(report.severity).toBe('warning');
    expect(report.creditsUsed).toBeNull();
  });
});

describe('SocioAPI positive contract tests', () => {
  it('passes the positive response contract suite', () => {
    expect(runPositiveContractSuite().filter(result=>!result.passed)).toEqual([]);
  });
  it('builds a safe Instagram search URL with the expected path and query', () => {
    const url = buildSearchUrl('https://api.socioapi.com','instagram','search_post',{keyword:'uji positif',page:'1'});
    expect(url.pathname).toBe('/api/v1/events/instagram/search');
    expect(url.searchParams.get('keyword')).toBe('uji positif');
    expect(url.searchParams.get('page')).toBe('1');
  });
});
