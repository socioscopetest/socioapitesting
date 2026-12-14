import type { Action, Platform } from './data';

export type TestCategory = 'social-search' | 'social-request' | 'social-detail' | 'broadcast' | 'core';
export type CoverageState = 'implemented-unverified-docs' | 'implemented';
export interface EndpointDefinition {
  id: string;
  platform: Platform;
  action: Action | 'post_detail';
  label: string;
  category: TestCategory;
  path: string;
  required: string[];
  requiredAnyOf?: string[][];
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
    { id: `${platform}.search-post`, platform, action: 'search_post' as Action, label: 'Search Post', category: 'social-search' as TestCategory, path: `/api/v1/events/${platform}/search`, required: ['event_type'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.search-profile`, platform, action: 'search_profile' as Action, label: 'Search Profile', category: 'social-search' as TestCategory, path: '/api/v1/senders/search', required: [], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-post`, platform, action: 'request_post' as Action, label: 'Request Post', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/posts`, required: ['keyword'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-reply`, platform, action: 'request_reply' as Action, label: 'Request Reply', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/reply`, required: ['url'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
    { id: `${platform}.request-profile`, platform, action: 'request_profile' as Action, label: 'Request Profile', category: 'social-request' as TestCategory, path: `/api/v1/social-media/${platform}/profile`, required: ['username'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState },
  ]),
  ...(['instagram','tiktok','twitter','facebook','youtube','threads'] as const).map(platform => ({
    id: `${platform}.detail`, platform, action: 'post_detail' as const, label: 'Post Detail', category: 'social-detail' as TestCategory,
    path: `/api/v1/events/${platform}/detail`, required: ['platform', 'post_id'], supportsNegativeTests: true, coverage: 'implemented' as CoverageState,
  })),
  ...(['search-groups','timeline-group','members-group'] as const).map((name, index) => ({
    id: `facebook.${name}`, platform: 'facebook' as Platform, action: (index === 0 ? 'request_search_groups' : index === 1 ? 'request_timeline_group' : 'request_members_group') as Action,
    label: name.replaceAll('-', ' '), category: 'social-request' as TestCategory, path: `/api/v1/social-media/facebook/${name}`,
    required: [index === 0 ? 'keyword' : 'target_id'], supportsNegativeTests: true, coverage: 'implemented-unverified-docs' as CoverageState,
  })),
  { id:'broadcast.tv', platform:'tv', action:'search_post', label:'TV Broadcast Search', category:'broadcast', path:'/api/v1/transcribe/search', required:[], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'broadcast.radio', platform:'radio', action:'search_post', label:'Radio Broadcast Search', category:'broadcast', path:'/api/v1/transcribe/search', required:[], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'broadcast.sources', platform:'radio', action:'search_post', label:'Radio Station List', category:'broadcast', path:'/api/v1/transcribe/sources', required:[], supportsNegativeTests:true, coverage:'implemented' },
  { id:'core.events', platform:'core', action:'search_post', label:'Core Events Search', category:'core', path:'/api/v1/events/search', required:[], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
  { id:'core.senders', platform:'core', action:'search_profile', label:'Core Senders Search', category:'core', path:'/api/v1/senders/search', required:[], supportsNegativeTests:true, coverage:'implemented-unverified-docs' },
];

export interface NegativeCase { id:string; label:string; input:unknown; expected:string }
export interface LocalTestResult { id:string; label:string; passed:boolean; detail:string; category:'negative'|'positive' }
export type ValidationSeverity = 'pass' | 'warning' | 'fail';
export interface ApiContractReport {
  severity: ValidationSeverity;
  checks: Array<{ id:string; label:string; severity:ValidationSeverity; detail:string }>;
  resultCount:number;
  creditsUsed:number|null;
}

/** Evaluates a captured upstream response without making another network request. */
export function inspectApiResponse(input:{
  httpStatus:number;
  bodyText:string;
  expectedPlatform?:string;
  persistenceSaved:boolean;
}):ApiContractReport {
  const checks:ApiContractReport['checks'] = [];
  let body:Record<string,unknown>|null=null;
  try {
    const parsed:unknown=JSON.parse(input.bodyText);
    if(parsed && typeof parsed==='object' && !Array.isArray(parsed)) body=parsed as Record<string,unknown>;
    checks.push({id:'json',label:'JSON response valid',severity:body?'pass':'fail',detail:body?'Respons berupa object JSON.':'Respons JSON harus berupa object, bukan array atau scalar.'});
  } catch {
    checks.push({id:'json',label:'JSON response valid',severity:'fail',detail:'Body bukan JSON yang valid.'});
  }
  const statusOk=input.httpStatus>=200 && input.httpStatus<300;
  checks.push({id:'http',label:'HTTP status',severity:statusOk?'pass':'fail',detail:`HTTP ${input.httpStatus}`});
  if(body) {
    const apiStatus=typeof body['status_code']==='number'?body['status_code']:input.httpStatus;
    const apiOk=apiStatus>=200 && apiStatus<300 && body['status']!=='error';
    checks.push({id:'api-status',label:'SocioAPI application status',severity:apiOk?'pass':'fail',detail:apiOk?'API status sukses.':`API status ${String(body['status']??apiStatus)}.`});
    const items=Array.isArray(body['data'])?body['data']:[];
    const resultCount=items.length;
    checks.push({id:'data-shape',label:'Data collection shape',severity:Array.isArray(body['data'])?'pass':'warning',detail:Array.isArray(body['data'])?`${resultCount} item pada data[].`:'Field data[] tidak ditemukan; cek kontrak endpoint.'});
    const billing=body['billing'] && typeof body['billing']==='object'&&!Array.isArray(body['billing'])?body['billing'] as Record<string,unknown>:{};
    const charge=billing['credit_used']??billing['credits_used'];
    const credits=typeof charge==='number'&&Number.isFinite(charge)?charge:null;
    checks.push({id:'billing',label:'Credit usage field',severity:credits!==null?'pass':'warning',detail:credits===null?'Biaya tidak dinyatakan eksplisit dalam response; jangan menganggap request gratis.':`${credits} kredit dilaporkan SocioAPI.`});
    checks.push({id:'persistence',label:'Database persistence',severity:input.persistenceSaved?'pass':'fail',detail:input.persistenceSaved?'Record monitoring_searches tersimpan.':'Record belum terkonfirmasi tersimpan.'});
    if(input.expectedPlatform) {
      const actual=typeof body['platform']==='string'?body['platform']:null;
      checks.push({id:'platform',label:'Platform consistency',severity:!actual||actual.toLowerCase()===input.expectedPlatform.toLowerCase()?'pass':'warning',detail:actual? `Response platform: ${actual}.`:'Response tidak menyertakan field platform.'});
    }
    return {severity:checks.some(x=>x.severity==='fail')?'fail':checks.some(x=>x.severity==='warning')?'warning':'pass',checks,resultCount,creditsUsed:credits};
  }
  checks.push({id:'persistence',label:'Database persistence',severity:'warning',detail:'Tidak dapat mengevaluasi payload yang tidak valid.'});
  return {severity:'fail',checks,resultCount:0,creditsUsed:null};
}

/** Negative HTTP cases are simulated locally; they never call SocioAPI or consume credits. */
export function runHttpNegativeSuite():LocalTestResult[] {
  const cases=[
    {id:'http-400',label:'400 Bad Request',status:400},
    {id:'http-401',label:'401 Unauthorized',status:401},
    {id:'http-403',label:'403 Forbidden / IP policy',status:403},
    {id:'http-404',label:'404 Not Found',status:404},
    {id:'http-429',label:'429 Rate Limited',status:429},
    {id:'http-500',label:'500 Upstream Error',status:500},
  ];
  return cases.map(test=>{
    const report=inspectApiResponse({httpStatus:test.status,bodyText:JSON.stringify({status:'error',status_code:test.status,message:`Simulated HTTP ${test.status}`}),persistenceSaved:true});
    const passed=report.severity==='fail'&&report.checks.some(check=>check.id==='http'&&check.severity==='fail');
    return {id:test.id,label:test.label,passed,detail:passed?'Status error dikenali sebagai kegagalan, bukan sukses.':'Status error salah diklasifikasikan.',category:'negative' as const};
  }).concat([
    {id:'invalid-json',label:'Body JSON rusak',passed:inspectApiResponse({httpStatus:200,bodyText:'{broken json',persistenceSaved:false}).severity==='fail',detail:'Malformed JSON harus gagal validasi.',category:'negative' as const},
    {id:'db-not-saved',label:'Database gagal menyimpan',passed:inspectApiResponse({httpStatus:200,bodyText:JSON.stringify({status:'success',data:[]}),persistenceSaved:false}).severity==='fail',detail:'HTTP 200 tidak boleh menutupi kegagalan persistensi.',category:'negative' as const},
    {id:'empty-data',label:'Data kosong',passed:inspectApiResponse({httpStatus:200,bodyText:JSON.stringify({status:'success',data:[]}),persistenceSaved:true}).severity==='warning',detail:'Data kosong diberi peringatan, bukan otomatis dianggap error atau sukses penuh.',category:'negative' as const},
    {id:'missing-billing',label:'Billing tidak tersedia',passed:inspectApiResponse({httpStatus:200,bodyText:JSON.stringify({status:'success',data:[]}),persistenceSaved:true}).severity==='warning',detail:'Biaya yang tidak dilaporkan ditandai belum diketahui.',category:'negative' as const},
  ]);
}

export function runPositiveContractSuite():LocalTestResult[] {
  const body=JSON.stringify({status:'success',status_code:200,platform:'instagram',data:[{id:'post-1'}],billing:{credit_used:0.1}});
  const report=inspectApiResponse({httpStatus:200,bodyText:body,expectedPlatform:'instagram',persistenceSaved:true});
  return [
    {id:'positive-valid-json',label:'Valid JSON response',passed:report.checks.find(x=>x.id==='json')?.severity==='pass',detail:'Object JSON valid dikenali.',category:'positive'},
    {id:'positive-http-200',label:'HTTP 200 response',passed:report.checks.find(x=>x.id==='http')?.severity==='pass',detail:'HTTP 2xx dikenali.',category:'positive'},
    {id:'positive-data',label:'Data array tersedia',passed:report.resultCount===1,detail:`${report.resultCount} hasil terdeteksi.`,category:'positive'},
    {id:'positive-billing',label:'Credit usage terbaca',passed:report.creditsUsed===0.1,detail:`Credit usage: ${report.creditsUsed??'unknown'}.`,category:'positive'},
    {id:'positive-persistence',label:'Database tersimpan',passed:report.checks.find(x=>x.id==='persistence')?.severity==='pass',detail:'Persistensi dikonfirmasi oleh input pemeriksaan.',category:'positive'},
  ];
}

const supportedPlatforms = new Set<Platform>(['tiktok','instagram','facebook','youtube','threads','twitter']);
const urlRules: Partial<Record<Platform, { hosts:string[]; path:RegExp }>> = {
  twitter: { hosts:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'], path:/\/status\/\d+/ },
  youtube: { hosts:['youtube.com','www.youtube.com','m.youtube.com','youtu.be'], path:/^\/(?:watch|shorts|live|embed)|^\// },
  threads: { hosts:['threads.net','www.threads.net','threads.com','www.threads.com'], path:/^\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+\/?$|^\/t\/[A-Za-z0-9_-]+\/?$/ },
  facebook: { hosts:['facebook.com','www.facebook.com','m.facebook.com','fb.watch'], path:/./ },
};

/** Shared official parameter contract used by the UI validator and server boundary. */
export interface PostDetailResponseReport { passed: boolean; resultCount: number; message: string }

export function inspectPostDetailResponse(input: { httpStatus: number; bodyText: string }): PostDetailResponseReport {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(input.bodyText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { passed: false, resultCount: 0, message: 'Respons harus berupa object JSON.' };
    body = parsed as Record<string, unknown>;
  } catch {
    return { passed: false, resultCount: 0, message: 'Body bukan JSON yang valid.' };
  }
  const apiStatus = typeof body['status_code'] === 'number' ? body['status_code'] : input.httpStatus;
  const statusOk = input.httpStatus >= 200 && input.httpStatus < 300 && apiStatus >= 200 && apiStatus < 300 && body['status'] !== 'error';
  const dataOk = Array.isArray(body['data']);
  const resultCount = dataOk ? (body['data'] as unknown[]).length : 0;
  return { passed: statusOk && dataOk, resultCount, message: !statusOk ? `Status SocioAPI gagal (HTTP ${input.httpStatus}).` : !dataOk ? 'Field data harus berupa array.' : resultCount === 0 ? 'Permintaan berhasil, tetapi tidak ada detail untuk ID ini.' : `${resultCount} detail berhasil diterima.` };
}

const DETAIL_PLATFORM_SET = new Set<string>(['instagram', 'tiktok', 'twitter', 'facebook', 'youtube', 'threads']);

export function validatePostDetailInput(platform: string, postId: string): string[] {
  const errors: string[] = [];
  if (!DETAIL_PLATFORM_SET.has(platform)) errors.push('Platform tidak mendukung endpoint Post Detail.');
  if (!postId.trim()) errors.push('post_id wajib diisi.');
  if (postId.trim().length > 300) errors.push('post_id maksimal 300 karakter.');
  return errors;
}

export function validateSocioAPIContract(platform:Platform, action:Action, params:Record<string,string>): string[] {
  const errors:string[] = [];
  if (action === 'search_post' && (supportedPlatforms.has(platform) || platform === 'news') && !params['event_type']?.trim()) {
    errors.push('event_type wajib dipilih untuk Search Post.');
  }
  if (supportedPlatforms.has(platform) && action.startsWith('request_') && params['count'] !== undefined && !/^(?:[1-9]|[1-9]\d|[12]\d\d|300)$/.test(params['count'])) {
    errors.push('Count harus berupa angka 1–300; jika dikosongkan SocioAPI memakai nilai default.');
  }
  return errors;
}

export function validateTestInput(platform:Platform, action:Action, params:Record<string,string>): string[] {
  const errors:string[] = [];
  if (Object.values(params).some(value => typeof value !== 'string' || value.length > 500)) errors.push('Parameter harus berupa string maksimal 500 karakter.');
  if (action.startsWith('request_') && !supportedPlatforms.has(platform)) errors.push('Endpoint Request hanya tersedia untuk platform media sosial.');
  const required = action === 'request_post' || action === 'request_search_groups' ? 'keyword'
    : action === 'request_reply' ? 'url' : action === 'request_profile' ? 'username'
    : action === 'request_timeline_group' || action === 'request_members_group' ? 'target_id' : null;
  if (required && !params[required]?.trim()) errors.push(`${required} wajib diisi.`);
  errors.push(...validateSocioAPIContract(platform, action, params));
  if (action.startsWith('request_') && ['youtube','threads','facebook','twitter'].includes(platform) && action !== 'request_search_groups' && action !== 'request_timeline_group' && action !== 'request_members_group' && action !== 'request_post' && action !== 'request_profile') {
    const rule = urlRules[platform];
    if (rule && params['url']?.trim()) {
      try {
        const url = new URL(params['url'].trim());
        if (url.protocol !== 'https:' || !rule.hosts.includes(url.hostname.toLowerCase()) || !rule.path.test(url.pathname)) errors.push(`URL tidak sesuai platform ${platform}.`);
      } catch { errors.push('URL tidak valid.'); }
    }
  }
  if (['request_search_groups','request_timeline_group','request_members_group'].includes(action) && platform !== 'facebook') errors.push('Endpoint Group hanya tersedia untuk Facebook.');
  if (platform === 'news' && action !== 'search_post') errors.push('News hanya mendukung Search Articles.');
  if ((platform === 'tv' || platform === 'radio') && action !== 'search_post') errors.push('TV dan Radio hanya mendukung Broadcast Search.');
  return errors;
}

export function runLocalTestSuite(): LocalTestResult[] {
  const cases: Array<{id:string;label:string;platform:Platform;action:Action;params:Record<string,string>;expect:string}> = [
    {id:'missing-keyword',label:'Keyword kosong ditolak',platform:'instagram',action:'request_post',params:{keyword:''},expect:'keyword wajib diisi.'},
    {id:'missing-event-type',label:'Event type kosong ditolak pada Search Post',platform:'instagram',action:'search_post',params:{keyword:'uji'},expect:'event_type wajib dipilih untuk Search Post.'},
    {id:'missing-reply-url',label:'URL reply hilang ditolak',platform:'twitter',action:'request_reply',params:{},expect:'url wajib diisi.'},
    {id:'invalid-twitter-host',label:'URL TikTok tidak boleh dipakai untuk Twitter',platform:'twitter',action:'request_reply',params:{url:'https://www.tiktok.com/@user/video/123'},expect:'URL tidak sesuai platform twitter.'},
    {id:'invalid-youtube-url',label:'URL domain asing ditolak untuk YouTube',platform:'youtube',action:'request_reply',params:{url:'https://example.com/video/123',count:'10'},expect:'URL tidak sesuai platform youtube.'},
    {id:'invalid-threads-path',label:'URL profil Threads bukan URL post',platform:'threads',action:'request_reply',params:{url:'https://www.threads.net/@akun',count:'10'},expect:'URL tidak sesuai platform threads.'},
    {id:'invalid-count-zero',label:'Count nol ditolak',platform:'youtube',action:'request_post',params:{keyword:'test',count:'0'},expect:'Count harus berupa angka 1–300'},
    {id:'invalid-count-over-limit',label:'Count lebih dari 300 ditolak',platform:'threads',action:'request_profile',params:{username:'akun',count:'301'},expect:'Count harus berupa angka 1–300'},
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
