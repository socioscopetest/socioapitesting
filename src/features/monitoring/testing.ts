import type { Action, Platform } from './data';

export type TestCategory = 'social-search' | 'social-request' | 'broadcast' | 'core';
export type CoverageState = 'implemented-unverified-docs' | 'implemented';
export interface EndpointDefinition {
  id: string;
  platform: Platform;
  action: Action;
  label: string;
  category: TestCategory;
  path: string;
  required: string[];
  supportsNegativeTests: boolean;
  coverage: CoverageState;
}

/**
 * Inventory of routes currently implemented in this repository.
 * This is deliberately NOT presented as the complete SocioAPI catalogue:
 * official documentation discovery is still required for unintegrated routes.
 */
export const implementedEndpointRegistry: EndpointDefinition[] = [
  ...(['tiktok','instagram','facebook','youtube','threads','twitter'] as Platform[]).flatMap(platform => [
    { id: `${platform}.search-post`, platform, action: 'search_post' as Action, label: 'Search Post', category: 'social-search' as TestCategory, path: `/api/v1/events/${platform}/search`, required: ['keyword'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.search-profile`, platform, action: 'search_profile' as Action, label: 'Search Profile', category: 'social-search' as TestCategory, path: '/api/v1/senders/search', required: ['username'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-post`, platform, action: 'request_post' as Action, label: 'Request Post', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/posts`, required: ['keyword'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-reply`, platform, action: 'request_reply' as Action, label: 'Request Reply', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/reply`, required: ['url'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-profile`, platform, action: 'request_profile' as Action, label: 'Request Profile', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/profile`, required: ['username'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
  ]),
  ...(['search-groups','timeline-group','members-group'] as const).map((name, index) => ({
    id: `facebook.${name}`, platform: 'facebook' as Platform, action: (['request_search_groups','request_timeline_group','request_members_group'] as Action[])[index],
    label: name.replaceAll('-', ' '), category: 'social-request' as TestCategory, path: `/api/v1/social-media/facebook/${name}`,
    required: [index === 0 ? 'keyword' : 'target_id'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState,
  })),
  { id:'broadcast.tv', platform:'tv', action:'search_post', label:'TV Broadcast Search', category:'broadcast', path:'/api/v1/transcribe/search', required:['keyword'], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'broadcast.radio', platform:'radio', action:'search_post', label:'Radio Broadcast Search', category:'broadcast', path:'/api/v1/transcribe/search', required:['keyword'], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'core.events', platform:'core', action:'search_post', label:'Core Events Search', category:'core', path:'/api/v1/events/search', required:['keyword'], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'core.senders', platform:'core', action:'search_profile', label:'Core Senders Search', category:'core', path:'/api/v1/senders/search', required:[], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
];

export interface NegativeCase { id:string; label:string; input:unknown; expected:string }
export interface LocalTestResult { id:string; label:string; passed:boolean; detail:string; category:'negative'|'positive' }

const supportedPlatforms = new Set<Platform>(['tiktok','instagram','facebook','youtube','threads','twitter']);
const urlRules: Partial<Record<Platform, { hosts:string[]; path:RegExp }>> = {
  twitter: { hosts:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'], path:/\/status\/\d+/ },
  youtube: { hosts:['youtube.com','www.youtube.com','m.youtube.com','youtu.be'], path:/^\/(?:watch|shorts|live|embed)|^\// },
  threads: { hosts:['threads.net','www.threads.net','threads.com','www.threads.com'], path:/^\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+\/?$|^\/t\/[A-Za-z0-9_-]+\/?$/ },
  facebook: { hosts:['facebook.com','www.facebook.com','m.facebook.com','fb.watch'], path:/./ },
};

export function validateTestInput(platform:Platform, action:Action, params:Record<string,string>): string[] {
  const errors:string[] = [];
  if (Object.values(params).some(value => typeof value !== 'string' || value.length > 500)) errors.push('Parameter harus berupa string maksimal 500 karakter.');
  if (action.startsWith('request_') && !supportedPlatforms.has(platform)) errors.push('Endpoint Request hanya tersedia untuk platform media sosial.');
  const required = action === 'request_post' || action === 'request_search_groups' || action === 'search_post' ? 'keyword'
    : action === 'request_reply' ? 'url' : action === 'request_profile' || action === 'search_profile' ? 'username'
    : action === 'request_timeline_group' || action === 'request_members_group' ? 'target_id' : null;
  if (required && !params[required]?.trim()) errors.push(`${required} wajib diisi.`);
  if (action.startsWith('request_') && ['youtube','threads','facebook','twitter'].includes(platform) && action !== 'request_search_groups' && action !== 'request_timeline_group' && action !== 'request_members_group' && action !== 'request_post' && action !== 'request_profile') {
    const rule = urlRules[platform];
    if (rule && params.url?.trim()) {
      try {
        const url = new URL(params.url.trim());
        if (url.protocol !== 'https:' || !rule.hosts.includes(url.hostname.toLowerCase()) || !rule.path.test(url.pathname)) errors.push(`URL tidak sesuai platform ${platform}.`);
      } catch { errors.push('URL tidak valid.'); }
    }
  }
  if ((platform === 'youtube' || platform === 'threads') && action.startsWith('request_')) {
    if (!/^(?:[1-9]|[1-9]\d|100)$/.test(params.count ?? '')) errors.push('Count harus berupa angka 1–100.');
  }
  if (platform === 'facebook' && ['request_search_groups','request_timeline_group','request_members_group'].includes(action)) {
    if (!/^(?:[1-9]|[1-9]\d|100)$/.test(params.count ?? '')) errors.push('Count harus berupa angka 1–100.');
  }
  if (['request_search_groups','request_timeline_group','request_members_group'].includes(action) && platform !== 'facebook') errors.push('Endpoint Group hanya tersedia untuk Facebook.');
  if (platform === 'news' && action !== 'search_post') errors.push('News hanya mendukung Search Articles.');
  if ((platform === 'tv' || platform === 'radio') && action !== 'search_post') errors.push('TV dan Radio hanya mendukung Broadcast Search.');
  return errors;
}

export function runLocalTestSuite(): LocalTestResult[] {
  const cases: Array<{id:string;label:string;platform:Platform;action:Action;params:Record<string,string>;expect:string}> = [
    {id:'missing-keyword',label:'Keyword kosong ditolak',platform:'instagram',action:'request_post',params:{keyword:''},expect:'keyword wajib diisi.'},
    {id:'missing-reply-url',label:'URL reply hilang ditolak',platform:'twitter',action:'request_reply',params:{},expect:'url wajib diisi.'},
    {id:'invalid-twitter-host',label:'URL TikTok tidak boleh dipakai untuk Twitter',platform:'twitter',action:'request_reply',params:{url:'https://www.tiktok.com/@user/video/123'},expect:'URL tidak sesuai platform twitter.'},
    {id:'invalid-youtube-url',label:'URL domain asing ditolak untuk YouTube',platform:'youtube',action:'request_reply',params:{url:'https://example.com/video/123',count:'10'},expect:'URL tidak sesuai platform youtube.'},
    {id:'invalid-threads-path',label:'URL profil Threads bukan URL post',platform:'threads',action:'request_reply',params:{url:'https://www.threads.net/@akun',count:'10'},expect:'URL tidak sesuai platform threads.'},
    {id:'invalid-count-zero',label:'Count nol ditolak',platform:'youtube',action:'request_post',params:{keyword:'test',count:'0'},expect:'Count harus berupa angka 1–100.'},
    {id:'invalid-count-over-limit',label:'Count lebih dari 100 ditolak',platform:'threads',action:'request_profile',params:{username:'akun',count:'101'},expect:'Count harus berupa angka 1–100.'},
    {id:'wrong-platform-group',label:'Group endpoint di platform selain Facebook ditolak',platform:'instagram',action:'request_timeline_group',params:{target_id:'123',count:'10'},expect:'Endpoint Group hanya tersedia untuk Facebook.'},
    {id:'empty-target-id',label:'Target ID grup kosong ditolak',platform:'facebook',action:'request_timeline_group',params:{target_id:'',count:'10'},expect:'target_id wajib diisi.'},
    {id:'oversized-param',label:'Parameter lebih dari 500 karakter ditolak',platform:'instagram',action:'request_post',params:{keyword:'x'.repeat(501)},expect:'maksimal 500 karakter.'},
    {id:'unsupported-tv-action',label:'TV tidak menerima request profile',platform:'tv',action:'request_profile',params:{username:'test'},expect:'Endpoint Request hanya tersedia'},
  ];
  return cases.map(test => {
    const errors = validateTestInput(test.platform,test.action,test.params);
    const passed = errors.some(error => error.includes(test.expect));
    return {id:test.id,label:test.label,passed,detail:passed ? 'Validasi negatif bekerja sesuai ekspektasi.' : `Ekspektasi: ${test.expect} | Hasil: ${errors.join(' | ') || 'tidak ada error'}`,category:'negative' as const};
  });
}
