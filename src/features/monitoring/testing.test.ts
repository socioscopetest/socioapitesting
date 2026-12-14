import { describe, expect, it } from 'vitest';
import { buildPostDetailUrl, buildSearchUrl, DETAIL_PLATFORMS } from './data';
import { officialEndpointCatalog, officialCatalogStatusCounts } from './catalog';
import { implementedEndpointRegistry, inspectApiResponse, inspectPostDetailResponse, runHttpNegativeSuite, runLocalTestSuite, runPositiveContractSuite, validatePostDetailInput, validateSocioAPIContract, validateTestInput } from './testing';

describe('Official SocioAPI documentation catalog', () => {
  it('contains all 61 official catalogue entries across 11 modules', () => {
    expect(officialEndpointCatalog).toHaveLength(61);
    expect(new Set(officialEndpointCatalog.map(item => item.module)).size).toBe(11);
    expect(new Set(officialEndpointCatalog.map(item => item.id)).size).toBe(61);
  });
  it('tracks the one-by-one route reconciliation statuses', () => {
    expect(officialCatalogStatusCounts).toEqual({
      Match: 54,
      'Path Mismatch': 0,
      'Parameter Mismatch': 0,
      'Belum Diimplementasikan': 4,
      'Perlu Konfirmasi SocioAPI': 3,
    });
  });
  it('has a detail documentation link for 58 endpoints and leaves Intelligence contracts unconfirmed', () => {
    expect(officialEndpointCatalog.filter(item => item.docsUrl).length).toBe(58);
    expect(officialEndpointCatalog.filter(item => item.module === 'Intelligence').every(item => item.status === 'Perlu Konfirmasi SocioAPI' && !item.officialPath && !item.docsUrl)).toBe(true);
  });
  it('marks every previously mismatched parameter row as reconciled', () => {
    expect(officialEndpointCatalog.filter(item => item.status === 'Parameter Mismatch')).toHaveLength(0);
    expect(officialEndpointCatalog.filter(item => item.status === 'Match')).toHaveLength(54);
  });
  it('marks six platform Post Detail endpoints as implemented and tracks the new station directory', () => {
    const details = officialEndpointCatalog.filter(item => ['instagram.detail','tiktok.detail','twitter.detail','facebook.detail','youtube.detail','threads.detail'].includes(item.id));
    expect(details).toHaveLength(6);
    expect(details.every(item => item.status === 'Match' && item.appRoute === item.officialPath)).toBe(true);
    expect(officialCatalogStatusCounts['Belum Diimplementasikan']).toBe(4);
    expect(officialCatalogStatusCounts.Match).toBe(54);
  });
  it('does not mark an unimplemented endpoint as an application route', () => {
    expect(officialEndpointCatalog.filter(item => item.status === 'Belum Diimplementasikan').every(item => item.appRoute === null)).toBe(true);
  });
});

describe('SocioAPI endpoint test registry', () => {
  it('contains the currently integrated endpoint routes without claiming full docs coverage', () => {
    expect(implementedEndpointRegistry.length).toBeGreaterThanOrEqual(30);
    expect(implementedEndpointRegistry.filter(item => item.category !== 'social-detail' && item.id !== 'broadcast.sources').every(item => item.coverage === 'implemented-unverified-docs')).toBe(true);
    expect(implementedEndpointRegistry.filter(item => item.category === 'social-detail')).toHaveLength(6);
    expect(implementedEndpointRegistry.find(item => item.id === 'broadcast.sources')).toMatchObject({ path: '/api/v1/transcribe/sources', coverage: 'implemented' });
  });
});

describe('SocioAPI local negative input validation', () => {
  it('passes the local negative input suite', () => {
    expect(runLocalTestSuite().filter(result => !result.passed)).toEqual([]);
  });
  it('requires event_type for platform Search Post', () => {
    expect(validateTestInput('instagram','search_post',{keyword:'uji'})).toContain('event_type wajib dipilih untuk Search Post.');
    expect(validateTestInput('instagram','search_post',{keyword:'uji',event_type:'post'})).toEqual([]);
  });
  it('allows Search Post without keyword when required event_type is present', () => {
    for (const platform of ['tiktok','instagram','facebook','youtube','threads','twitter'] as const) {
      expect(validateTestInput(platform,'search_post',{event_type:'post'})).toEqual([]);
      expect(validateTestInput(platform,'search_post',{})).toContain('event_type wajib dipilih untuk Search Post.');
    }
    expect(validateTestInput('news','search_post',{event_type:'post'})).toEqual([]);
    expect(validateTestInput('tv','search_post',{})).toEqual([]);
    expect(validateTestInput('radio','search_post',{})).toEqual([]);
  });
  it('allows Search Profile with no username or name because both are optional', () => {
    for (const platform of ['tiktok','instagram','facebook','youtube','threads','twitter'] as const) {
      expect(validateTestInput(platform,'search_profile',{})).toEqual([]);
    }
  });
  it('enforces the documented 1–300 request count consistently on all six social platforms', () => {
    const platforms = ['tiktok','instagram','facebook','youtube','threads','twitter'] as const;
    const actions = ['request_post','request_reply','request_profile'] as const;
    for (const platform of platforms) {
      for (const action of actions) {
        expect(validateSocioAPIContract(platform,action,{count:'300'})).toEqual([]);
        expect(validateSocioAPIContract(platform,action,{count:'301'}).join(' ')).toContain('1–300');
        expect(validateSocioAPIContract(platform,action,{})).toEqual([]);
      }
    }
  });
  it('builds requests with optional search filters omitted and the documented count maximum', () => {
    const post = buildSearchUrl('https://api.socioapi.com','tiktok','search_post',{keyword:'',event_type:'post'});
    expect(post.pathname).toBe('/api/v1/events/tiktok/search');
    expect(Object.fromEntries(post.searchParams)).toEqual({event_type:'post'});
    const profile = buildSearchUrl('https://api.socioapi.com','instagram','search_profile',{});
    expect(profile.pathname).toBe('/api/v1/senders/search');
    expect(Object.fromEntries(profile.searchParams)).toEqual({platform:'instagram'});
    const broadcast = buildSearchUrl('https://api.socioapi.com','tv','search_post',{keyword:''});
    expect(Object.fromEntries(broadcast.searchParams)).toEqual({source_type:'tv'});
    for (const platform of ['tiktok','instagram','facebook','youtube','threads','twitter'] as const) {
      const request = buildSearchUrl('https://api.socioapi.com',platform,'request_post',{keyword:'uji',count:'300'});
      expect(request.searchParams.get('count')).toBe('300');
    }
  });
  it('accepts name-only profile search', () => {
    expect(validateTestInput('facebook','search_profile',{name:'Fraksi NasDem'})).toEqual([]);
  });
  it('accepts request count up to 300 and rejects 301', () => {
    expect(validateTestInput('facebook','request_post',{keyword:'uji',count:'300'})).toEqual([]);
    expect(validateTestInput('youtube','request_reply',{url:'https://www.youtube.com/watch?v=abcdefghijk',count:'301'}).join(' ')).toContain('1–300');
  });
  it('allows omitted count so SocioAPI can apply its default', () => {
    expect(validateTestInput('threads','request_profile',{username:'akun'})).toEqual([]);
  });
  it('rejects malformed cross-platform reply URLs', () => {
    expect(validateTestInput('twitter','request_reply',{url:'https://tiktok.com/@a/video/1'}).length).toBeGreaterThan(0);
  });
  it('rejects oversized parameter values', () => {
    expect(validateTestInput('instagram','request_post',{keyword:'x'.repeat(501)}).join(' ')).toContain('500');
  });
});

describe('Six-platform Post Detail contract', () => {
  it('builds the documented GET path and required query parameters for all six platforms', () => {
    for (const platform of DETAIL_PLATFORMS) {
      const url = buildPostDetailUrl('https://api.socioapi.com', platform, 'post id/123');
      expect(url.pathname).toBe(`/api/v1/events/${platform}/detail`);
      expect(url.searchParams.get('platform')).toBe(platform);
      expect(url.searchParams.get('post_id')).toBe('post id/123');
    }
  });
  it('accepts a non-empty ID for each supported platform', () => {
    for (const platform of DETAIL_PLATFORMS) expect(validatePostDetailInput(platform, '123456')).toEqual([]);
  });
  it('rejects missing, oversized, and unsupported detail inputs without a network call', () => {
    expect(validatePostDetailInput('instagram', ' ')).toContain('post_id wajib diisi.');
    expect(validatePostDetailInput('tiktok', 'x'.repeat(301)).join(' ')).toContain('300 karakter');
    expect(validatePostDetailInput('news', '123')).toContain('Platform tidak mendukung endpoint Post Detail.');
  });
});

describe('Post Detail response validation', () => {
  it('accepts a successful response with one detail record', () => {
    const report = inspectPostDetailResponse({ httpStatus: 200, bodyText: JSON.stringify({ status: 'success', status_code: 200, data: [{ original_id: '123' }] }) });
    expect(report.passed).toBe(true);
    expect(report.resultCount).toBe(1);
  });
  it('rejects malformed JSON, non-2xx responses, and missing data arrays', () => {
    expect(inspectPostDetailResponse({ httpStatus: 200, bodyText: '{broken' }).passed).toBe(false);
    expect(inspectPostDetailResponse({ httpStatus: 401, bodyText: JSON.stringify({ status: 'error', status_code: 401, data: [] }) }).passed).toBe(false);
    expect(inspectPostDetailResponse({ httpStatus: 200, bodyText: JSON.stringify({ status: 'success' }) }).passed).toBe(false);
  });
  it('reports an empty successful result without misclassifying it as an HTTP error', () => {
    const report = inspectPostDetailResponse({ httpStatus: 200, bodyText: JSON.stringify({ status: 'success', status_code: 200, data: [] }) });
    expect(report.passed).toBe(true);
    expect(report.resultCount).toBe(0);
    expect(report.message).toContain('tidak ada detail');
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


describe('Radio Station List response normalization', () => {
  it('accepts radio and TV sources with the documented source fields', async () => {
    const { getRadioSourceItems } = await import('./data');
    const items = getRadioSourceItems({ data: [
      { name: 'RRI PRO 1 Kupang', key_name: 'rri_pro_1_kupang', media: 'local', type: 'radio', url: 'https://radio.example/stream.mp3' },
      { name: 'CNA', key_name: 'cna', media: 'international', type: 'tv', url: 'https://tv.example/live' },
    ] });
    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('RRI PRO 1 Kupang');
    expect(items[1]?.type).toBe('tv');
  });

  it('safely ignores malformed source rows and missing data arrays', async () => {
    const { getRadioSourceItems } = await import('./data');
    expect(getRadioSourceItems({ data: [{ name: 'Incomplete' }, null, { name: 'Valid', key_name: 'valid', media: 'local', type: 'radio', url: 'https://radio.example/live' }] })).toHaveLength(1);
    expect(getRadioSourceItems({})).toEqual([]);
  });
});
