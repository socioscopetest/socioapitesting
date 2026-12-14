export const DETAIL_PLATFORMS = ['instagram', 'tiktok', 'twitter', 'facebook', 'youtube', 'threads'] as const;
export type DetailPlatform = (typeof DETAIL_PLATFORMS)[number];
export type Platform = 'tiktok' | 'instagram' | 'facebook' | 'youtube' | 'threads' | 'twitter' | 'news' | 'tv' | 'radio' | 'core';
export type Action = 'search_post' | 'search_profile' | 'request_post' | 'request_reply' | 'request_profile' | 'request_search_groups' | 'request_timeline_group' | 'request_members_group';
export type Item = Record<string, unknown>;
export interface ApiResult { http_status: number; outbound_ip?: string | null; payload: Item }
export const emptyResult = (): ApiResult => ({ http_status: 0, outbound_ip: null, payload: {} });
export interface SavedInstagramSearch {
  platform: Platform;
  id: string;
  action: Action;
  params_json: string;
  response_json: string;
  http_status: number;
  credits_used: number | null;
  result_count: number;
  created_at: string;
  sync_status?: 'success' | 'failed';
  error_message?: string | null;
  synced_at?: string | null;
  updated_at?: string;
  job_id?: string | null;
  upstream_platform?: string | null;
  upstream_username?: string | null;
}
export const shouldSyncInstagramResult = (platform: Platform, status: number): boolean => platform === 'instagram' && status === 200;
export const asRecord = (value: unknown): Item => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Item : {};
export const display = (value: unknown): string => value === null || value === undefined || value === '' ? 'N/A' : String(value);
export const metric = (value: unknown): string => typeof value === 'number' ? new Intl.NumberFormat('en-US', { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value) : display(value);
export const numberValue = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
export const latencyDisplay = (value: unknown): string => value === null || value === undefined ? 'N/A' : typeof value === 'number' || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)) ? `${value} ms` : display(value);
export const dateWIB = (value: unknown): string => {
  if (typeof value !== 'string' && typeof value !== 'number') return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(date) + ' WIB';
};
export const getItems = (payload: Item): Item[] => Array.isArray(payload['data']) ? payload['data'].map(asRecord) : [];
export const creditsUsed = (result: ApiResult): number | null => {
  const billing = asRecord(result.payload['billing']);
  // Trust an explicit upstream charge, including 0. Empty data alone does not mean free:
  // Search Profile may consume credits while returning no profiles.
  return numberValue(billing['credit_used'] ?? billing['credits_used']);
};
export const emptyResultsMessage = (payload: Item): string => {
  const message = payload['message'];
  return typeof message === 'string' && message.trim() ? message : 'Tidak ada data yang dikembalikan oleh SocioAPI.';
};
export function profileMetricValues(item: Item, platform: Platform) {
  const stats = asRecord(item['metrics']);
  return {
    followers: item['followers'] ?? item['follower_count'] ?? stats['followers'] ?? stats['follower_count'],
    following: item['following'] ?? item['following_count'] ?? stats['following'] ?? stats['following_count'],
    likes: item['likes'] ?? item['favorites'] ?? item['favourites_count'] ?? stats['likes'] ?? stats['favourites_count'],
    posts: item[platform === 'tiktok' ? 'videos' : 'posts'] ?? item['event_count'] ?? stats[platform === 'tiktok' ? 'videos' : 'posts'] ?? stats['event_count'],
  };
}
export const httpError = (status: number): string => ({ 400: 'Parameter pencarian tidak valid. Periksa keyword, tanggal, dan halaman.', 401: 'Akses tidak terautentikasi. Periksa kunci SocioAPI atau masuk kembali.', 402: 'Kredit SocioAPI tidak mencukupi untuk pencarian ini.', 403: 'Akses ditolak. Akun Anda tidak memiliki izin untuk endpoint ini.', 429: 'Terlalu banyak permintaan. Silakan coba lagi sebentar lagi.', 502: 'Server tidak dapat menjangkau SocioAPI. Periksa DNS, TLS, jaringan, atau base URL.', 503: 'Kunci SocioAPI belum dikonfigurasi.', 504: 'SocioAPI tidak merespons dalam batas waktu 30 detik.' }[status] ?? `Layanan SocioAPI tidak tersedia (HTTP ${status}). Coba kembali.`);
export const responseError = (result: ApiResult): string => {
  const upstreamMessage = typeof result.payload['message'] === 'string' ? result.payload['message'] : '';
  if (result.http_status === 401) return 'SocioAPI menolak autentikasi (HTTP 401). Periksa apakah SOCIOAPI_API_KEY masih aktif dan benar; buat/ganti key di console SocioAPI bila sudah dicabut. Login SocioScope tidak terpengaruh.';
  if (result.http_status === 403 && /IP Whitelist|IP .*not whitelisted/i.test(upstreamMessage)) {
    return `SocioAPI menolak IP server (HTTP 403). Izinkan outbound IP ${display(result.outbound_ip)} pada pengaturan whitelist SocioAPI. IP egress Vercel dapat berubah.`;
  }
  if (result.http_status === 403) return 'SocioAPI menolak akses (HTTP 403). Periksa status API key, permission scope, dan hak akses endpoint pada console SocioAPI.';
  return httpError(result.http_status);
};
export function buildPostDetailUrl(base: string, platform: DetailPlatform, postId: string): URL {
  const url = new URL(`/api/v1/events/${platform}/detail`, base);
  url.searchParams.set('platform', platform);
  url.searchParams.set('post_id', postId.trim());
  return url;
}

export function buildSearchUrl(base: string, platform: Platform, action: Action, params: Record<string, string>): URL {
  const broadcast = platform === 'tv' || platform === 'radio';
  const core = platform === 'core';
  const requestEndpoint = action === 'request_post' ? `/api/v1/social-media/${platform}/posts` : action === 'request_reply' ? `/api/v1/social-media/${platform}/reply` : action === 'request_profile' ? `/api/v1/social-media/${platform}/profile` : action === 'request_search_groups' ? `/api/v1/social-media/${platform}/search-groups` : action === 'request_timeline_group' ? `/api/v1/social-media/${platform}/timeline-group` : action === 'request_members_group' ? `/api/v1/social-media/${platform}/members-group` : null;
  const url = new URL(requestEndpoint ?? (broadcast ? '/api/v1/transcribe/search' : core && action === 'search_profile' ? '/api/v1/senders/search' : core ? '/api/v1/events/search' : action === 'search_post' ? `/api/v1/events/${platform}/search` : '/api/v1/senders/search'), base);
  const allowed = requestEndpoint ? action === 'request_post' ? ['keyword', 'count'] : action === 'request_reply' ? ['url', 'count'] : action === 'request_profile' ? ['username', 'count'] : action === 'request_search_groups' ? ['keyword', 'count'] : ['target_id', 'count'] : broadcast ? ['keyword', 'source_name', 'source_type', 'start_date', 'end_date', 'page', 'size', 'sort_by', 'sort_order', 'status'] : core && action === 'search_profile' ? ['platform', 'username', 'name', 'page', 'size'] : core ? ['keyword', 'platform', 'event_type', 'start_date', 'end_date', 'page', 'size', 'sort_by', 'sort_order'] : action === 'search_post' ? ['keyword', 'event_type', 'start_date', 'end_date', 'sort_by', 'sort_order', 'page', 'cursor'] : ['username', 'name', 'page', 'size'];
  for (const key of allowed) { const value = params[key]; if (value?.trim()) url.searchParams.set(key, value.trim()); }
  if (broadcast) url.searchParams.set('source_type', platform);
  if (action === 'search_profile' && platform !== 'core' && params['platform'] === undefined) url.searchParams.set('platform', platform);
  return url;
}
export function previewResult(platform: Platform, action: Action): ApiResult {
  return {
    http_status: 0,
    payload: {
      status: 'idle',
      platform,
      action,
      message: 'Belum ada hasil live. Jalankan pencarian untuk mengambil data langsung dari SocioAPI.',
      data: [],
      pagination: { total_items: 0, total_pages: 0, current_page: 1, page_size: 10 },
      billing: { remaining_credits: null, credit_used: null },
    },
  };
}


export interface RadioSource {
  name: string;
  key_name: string;
  media: string;
  type: string;
  url: string;
}

/** Keep only complete source records from the SocioAPI directory response. */
export function getRadioSourceItems(payload: Item): RadioSource[] {
  if (!Array.isArray(payload['data'])) return [];
  return payload['data'].flatMap((value): RadioSource[] => {
    const item = asRecord(value);
    const fields = ['name', 'key_name', 'media', 'type', 'url'] as const;
    if (!fields.every(field => typeof item[field] === 'string' && (item[field] as string).trim().length > 0)) return [];
    return [{
      name: (item['name'] as string).trim(),
      key_name: (item['key_name'] as string).trim(),
      media: (item['media'] as string).trim().toLowerCase(),
      type: (item['type'] as string).trim().toLowerCase(),
      url: (item['url'] as string).trim(),
    }];
  });
}
