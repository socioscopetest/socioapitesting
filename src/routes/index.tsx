import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowUpRight, ArrowRight, ArrowLeft, Bell, Bookmark, ChevronRight, CircleHelp, Code2, Coins, Copy, Database, FileText, Globe2, History, Instagram, LayoutDashboard, Loader2, Music2, RefreshCw, Search, ShieldCheck, UserRound, Users, Zap, Clock3, Layers, Hash, Radio, Tv, Youtube, Facebook, AtSign, Newspaper, CheckCircle2, LogOut, Sun, Moon, Wrench, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast, Toaster } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { checkSocioAPIHost, checkSocioAPIRequestStatus, checkSocioAPIJobStream, getSocioAPIBilling, getSocioAPIPostDetail, searchSocioAPI } from '@/features/monitoring/search.functions';
import { listMonitoringSearches } from '@/features/monitoring/history.functions';
import { PostDetailDialog, ResultCard } from '@/features/monitoring/results';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { AppSidebar } from '@/components/app-sidebar';
import { getDashboardSidebarKey, isSidebarItemActive } from '@/lib/sidebar-navigation';
import { asRecord, display, getItems, numberValue, creditsUsed, dateWIB, emptyResult, responseError, latencyDisplay, emptyResultsMessage, type Platform, type DetailPlatform, type Action, type ApiResult, type Item, type SavedInstagramSearch } from '@/features/monitoring/data';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'SocioScope — Social Media Monitoring' },
    { name: 'description', content: 'Cari postingan dan profil TikTok, Instagram, Facebook, YouTube, Threads, X / Twitter, dan News. Pantau percakapan, engagement, dan kredit SocioAPI dalam satu dashboard.' },
    { property: 'og:title', content: 'SocioScope — Social Media Monitoring' },
    { property: 'og:description', content: 'Dashboard monitoring multi-platform untuk pencarian postingan dan profil TikTok, Instagram, Facebook, YouTube, dan Threads.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Index,
});

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="min-w-0"><span className="field-label">{label}</span>{children}</label>; }
function socialPlatformLabel(platform: Platform): string { return ({ tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', threads: 'Threads', twitter: 'X / Twitter' } as Partial<Record<Platform, string>>)[platform] ?? platform; }
function savedActionLabel(action: Action): string { return ({ search_post: 'Search Post', search_profile: 'Search Profile', request_post: 'Request Search Post', request_reply: 'Request Search Reply', request_profile: 'Request Search Profile', request_search_groups: 'Request Search Groups', request_timeline_group: 'Request Timeline Group', request_members_group: 'Request Members Group' } as Record<Action, string>)[action]; }
function savedQuery(saved: SavedInstagramSearch): string {
  try { const params = asRecord(JSON.parse(saved.params_json)); return display(params['keyword'] ?? params['username'] ?? params['name']); }
  catch { return 'N/A'; }
}
function Index() {
  const [platform, setPlatform] = useState<Platform>('tiktok');
  const [action, setAction] = useState<Action>('search_post');
  const [result, setResult] = useState<ApiResult>(() => emptyResult());
  const [preview, setPreview] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [start, setStart] = useState(''); const [end, setEnd] = useState('');
  const [sortBy, setSortBy] = useState('time'); const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1); const [cursor, setCursor] = useState('');
  const [username, setUsername] = useState(''); const [name, setName] = useState(''); const [size, setSize] = useState(10);
  const [sourceName, setSourceName] = useState(''); const [broadcastStatus, setBroadcastStatus] = useState('transcribed');
  const [requestUrl, setRequestUrl] = useState(''); const [requestCount, setRequestCount] = useState(20); const [targetId, setTargetId] = useState('');
  const [corePlatform, setCorePlatform] = useState(''); const [coreEventType, setCoreEventType] = useState('post'); const [socialEventType, setSocialEventType] = useState('post');
  const [coreBroadcastMode, setCoreBroadcastMode] = useState(false); const [coreBroadcastType, setCoreBroadcastType] = useState<'tv' | 'radio'>('tv');
  const [history, setHistory] = useState<Record<Platform, string[]>>({ tiktok: [], instagram: [], facebook: [], youtube: [], threads: [], twitter: [], news: [], tv: [], radio: [], core: [] });
  const [filter, setFilter] = useState(''); const [raw, setRaw] = useState(false);
  const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const [inspect, setInspect] = useState<Item | null>(null);
  const [help, setHelp] = useState(false); const [notifications, setNotifications] = useState(false);
  const [user, setUser] = useState<string | null>(null); const [authLoading, setAuthLoading] = useState(true); const [authOpen, setAuthOpen] = useState(false); const [userId, setUserId] = useState<string | null>(null); const [theme, setTheme] = useState<'light' | 'dark'>('light'); const [themeLoading, setThemeLoading] = useState(true); const [profilePreferences, setProfilePreferences] = useState<Record<string, Json>>({});
  const [credits, setCredits] = useState<number | null>(null);
  const [billingDetails, setBillingDetails] = useState<{monthly_limit:number;current_usage:number;remaining_credits:number;package_id:number|null;package_name:string|null;subscription:Record<string,unknown>|null}|null>(null);
  const [billingSyncedAt, setBillingSyncedAt] = useState<string | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState('');
  const [savedSearches, setSavedSearches] = useState<SavedInstagramSearch[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [syncedSearchId, setSyncedSearchId] = useState<string | null>(null);
  const [viewingSaved, setViewingSaved] = useState(false);
  const searchAPI = useServerFn(searchSocioAPI);
  const fetchPostDetail = useServerFn(getSocioAPIPostDetail);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailPayload, setDetailPayload] = useState<Item | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailPostId, setDetailPostId] = useState('');
  const [detailPlatform, setDetailPlatform] = useState<DetailPlatform>('instagram');
  const [detailHttpStatus, setDetailHttpStatus] = useState<number | null>(null);
  const [detailCredits, setDetailCredits] = useState<number | null>(null);
  const fetchBilling = useServerFn(getSocioAPIBilling);
  const fetchRequestStatus = useServerFn(checkSocioAPIRequestStatus);
  const fetchJobStream = useServerFn(checkSocioAPIJobStream);
  const [statusCheckMode, setStatusCheckMode] = useState(false);
  const [lastEventId, setLastEventId] = useState('');
  const [statusEvents, setStatusEvents] = useState<Array<{event:string;data:unknown;id:string|null}>>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusHttp, setStatusHttp] = useState<number|null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [jobId, setJobId] = useState('');
  const [jobStreamEvents, setJobStreamEvents] = useState<Array<{event:string;data:unknown;id:string|null}>>([]);
  const [jobStreamMessage, setJobStreamMessage] = useState('');
  const [jobStreamHttp, setJobStreamHttp] = useState<number|null>(null);
  const [jobStreamLoading, setJobStreamLoading] = useState(false);
  const checkAPIHost = useServerFn(checkSocioAPIHost);
  const [connectionCheck, setConnectionCheck] = useState<{reachable:boolean;key_configured:boolean;host_status:number|null;outbound_ip:string|null;message:string}|null>(null);
  const [checkingConnection, setCheckingConnection] = useState(false);
  async function runConnectionCheck() {
    if (!user) { setAuthOpen(true); return; }
    setCheckingConnection(true);
    try {
      const result = await checkAPIHost();
      setConnectionCheck(result);
      if (result.reachable && result.key_configured) toast.success('Host SocioAPI terjangkau; API key terdeteksi di server. Endpoint dan validitas key belum diuji.');
      else if (result.reachable) toast.warning('Host terjangkau, tetapi API key belum terkonfigurasi.');
      else toast.error(result.message);
    } catch (cause) {
      console.error('SocioAPI host check failed:', cause);
      toast.error('Pemeriksaan koneksi gagal. Periksa sesi login dan konfigurasi server.');
    } finally { setCheckingConnection(false); }
  }
  const syncBilling = useCallback(async (silent = false) => {
    if (!userId) return;
    setBillingLoading(true);
    try {
      const response = await fetchBilling();
      if (!response.ok) { setBillingError(response.message); if (!silent) toast.error('Saldo SocioAPI gagal diperbarui: ' + response.message); return; }
      setCredits(response.billing.remaining_credits); setBillingDetails(response.billing); setBillingSyncedAt(response.synced_at); setBillingError('');
      const current = await supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle();
      const existing = current.data?.preferences && typeof current.data.preferences === 'object' && !Array.isArray(current.data.preferences) ? current.data.preferences as Record<string, Json> : {};
      const nextPreferences = { ...existing, socioapi_billing_snapshot: { ...response.billing, synced_at: response.synced_at } as unknown as Json };
      const saved = await supabase.from('profiles').update({ preferences: nextPreferences, updated_at: new Date().toISOString() }).eq('id', userId);
      if (current.error || saved.error) console.error('Unable to cache SocioAPI billing snapshot:', current.error?.message || saved.error?.message); else setProfilePreferences(nextPreferences);
      if (!silent) toast.success('Saldo SocioAPI berhasil disinkronkan.');
    } catch (cause) { const message = cause instanceof Error ? cause.message : 'Gagal mengambil saldo SocioAPI.'; setBillingError(message); if (!silent) toast.error(message); }
    finally { setBillingLoading(false); }
  }, [userId, fetchBilling]);
  useEffect(() => {
    if (!userId) { setCredits(null); setBillingDetails(null); setBillingSyncedAt(null); setBillingError(''); return; }
    const cached = profilePreferences['socioapi_billing_snapshot'];
    if (cached && typeof cached === 'object' && !Array.isArray(cached)) {
      const snapshot = cached as Record<string, Json>; const remaining = numberValue(snapshot['remaining_credits']);
      if (remaining !== null) { setCredits(remaining); setBillingDetails({ monthly_limit: numberValue(snapshot['monthly_limit']) ?? 0, current_usage: numberValue(snapshot['current_usage']) ?? 0, remaining_credits: remaining, package_id: numberValue(snapshot['package_id']), package_name: typeof snapshot['package_name'] === 'string' ? snapshot['package_name'] : null, subscription: snapshot['subscription'] && typeof snapshot['subscription'] === 'object' && !Array.isArray(snapshot['subscription']) ? snapshot['subscription'] as Record<string, unknown> : null }); setBillingSyncedAt(typeof snapshot['synced_at'] === 'string' ? snapshot['synced_at'] : null); }
    }
    void syncBilling(true); const timer = window.setInterval(() => void syncBilling(true), 60000); return () => window.clearInterval(timer);
  }, [userId, profilePreferences, syncBilling]);
  const listSavedSearches = useServerFn(listMonitoringSearches);
  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try { setSavedSearches((await listSavedSearches()).items); }
    catch { toast.error('Riwayat pencarian belum dapat dimuat. Silakan coba lagi.'); }
    finally { setHistoryLoading(false); }
  }, [listSavedSearches]);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) { setUser(data.session?.user.email ?? data.session?.user.id ?? null); setUserId(data.session?.user.id ?? null); setAuthLoading(false); if (error) console.error('Unable to restore Supabase session:', error); }
    }).catch((error: unknown) => { console.error('Unable to restore Supabase session:', error); if (mounted) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { setUser(session?.user.email ?? session?.user.id ?? null); setUserId(session?.user.id ?? null); setAuthLoading(false); });
    return () => { mounted = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    let active = true;
    if (!userId) {
      setTheme('light'); setProfilePreferences({});
      document.documentElement.classList.remove('dark');
      setThemeLoading(false);
      return () => { active = false; };
    }
    setThemeLoading(true);
    Promise.resolve(supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle()).then(({ data, error }) => {
      if (!active) return;
      if (error) console.error('Unable to load saved appearance preference:', error);
      const prefs = data?.preferences && typeof data.preferences === 'object' && !Array.isArray(data.preferences) ? data.preferences as Record<string, Json> : {};
      const savedTheme = prefs['theme'] === 'dark' ? 'dark' : 'light';
      setProfilePreferences(prefs);
      setTheme(savedTheme);
      document.documentElement.classList.toggle('dark', savedTheme === 'dark');
      setThemeLoading(false);
    }).catch((error: unknown) => {
      console.error('Unable to load saved appearance preference:', error);
      if (active) { setTheme('light'); document.documentElement.classList.remove('dark'); setThemeLoading(false); }
    });
    const activeSidebarKey = getDashboardSidebarKey({ platform, action, coreBroadcastMode, statusCheckMode });

  return () => { active = false; };
  }, [userId]);
  useEffect(() => {
    // Every signed-in account starts with a clean, manually configurable search workspace.
    setKeyword(''); setUsername(''); setName(''); setSourceName('');
    setStart(''); setEnd(''); setPage(1); setCursor(''); setFilter('');
    setResult(emptyResult()); setPreview(false); setError('');
    setSyncedSearchId(null); setViewingSaved(false);
  }, [userId]);
  useEffect(() => {
    if (user) void refreshHistory();
    if (!user) setSavedSearches([]);
  }, [user, platform, refreshHistory]);
  const isSocialRequest = action.startsWith('request_');
  const post = action === 'search_post';
  const isBroadcast = platform === 'tv' || platform === 'radio' || (platform === 'core' && coreBroadcastMode);
  const requestPlatform: Platform = platform === 'core' && coreBroadcastMode ? coreBroadcastType : platform;
  const platformName = platform === 'core' ? (coreBroadcastMode ? 'SOCIOAPI Core · Search TV/Radio Broadcast' : post ? 'SOCIOAPI Core · Post Omnichannel' : 'SOCIOAPI Core · Profile Omnichannel') : platform === 'tiktok' ? 'TikTok' : platform === 'instagram' ? 'Instagram' : platform === 'facebook' ? 'Facebook' : platform === 'youtube' ? 'YouTube' : platform === 'threads' ? 'Threads' : platform === 'news' ? 'News' : platform === 'tv' ? 'TV Broadcast' : platform === 'radio' ? 'Radio Broadcast' : 'X / Twitter';
  const pagination = asRecord(result.payload['pagination']);
  const items = getItems(result.payload);
  const currentPage = numberValue(pagination['current_page']) ?? page;
  const totalPages = numberValue(pagination['total_pages']);
  const nextCursor = typeof pagination['next_cursor'] === 'string' && pagination['next_cursor'] ? pagination['next_cursor'] : null;
  const filtered = items.filter(item => JSON.stringify(item).toLowerCase().includes(filter.toLowerCase()));
  const used = creditsUsed(result);
  async function openPostDetail(item: Item) {
    const allowed = ['instagram', 'tiktok', 'twitter', 'facebook', 'youtube', 'threads'];
    if (!allowed.includes(requestPlatform)) return;
    const rawId = item['original_id'] ?? item['post_id'] ?? item['id'];
    const postId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
    if (!postId) { toast.error('ID postingan tidak tersedia pada hasil pencarian ini.'); return; }
    if (!user) { setAuthOpen(true); return; }
    const selectedPlatform = requestPlatform as DetailPlatform;
    setDetailPlatform(selectedPlatform); setDetailPostId(postId); setDetailPayload(null); setDetailError('');
    setDetailHttpStatus(null); setDetailCredits(null); setDetailOpen(true); setDetailLoading(true);
    try {
      const response = await fetchPostDetail({ data: { platform: selectedPlatform, post_id: postId } });
      const payload = asRecord(JSON.parse(response.payloadJSON));
      const billing = asRecord(payload['billing']);
      const creditValue = billing['credit_used'] ?? billing['credits_used'];
      setDetailPayload(payload); setDetailHttpStatus(response.http_status);
      setDetailCredits(typeof creditValue === 'number' && Number.isFinite(creditValue) ? creditValue : null);
      const apiStatus = typeof payload['status_code'] === 'number' ? payload['status_code'] : response.http_status;
      if (response.http_status < 200 || response.http_status >= 300 || apiStatus < 200 || apiStatus >= 300 || payload['status'] === 'error') {
        const message = payload['message'] ?? payload['detail'] ?? `SocioAPI merespons HTTP ${response.http_status}.`;
        setDetailError(String(message));
      }
    } catch (cause) {
      setDetailError(cause instanceof Error ? cause.message : 'Detail postingan gagal dimuat.');
    } finally { setDetailLoading(false); }
  }

  function changeMode(p: Platform, a: Action) {
    const nextAction = p === 'news' || p === 'tv' || p === 'radio' ? 'search_post' : a;
    setPlatform(p); setCoreBroadcastMode(false); setStatusCheckMode(false); setAction(nextAction); setJobId(''); setPage(1); setCursor(''); setFilter(''); setError(''); setRaw(false);
    setPreview(false); setResult(emptyResult()); setKeyword(''); setUsername(''); setName(''); setRequestUrl(''); setRequestCount(20); setTargetId(''); setSourceName(''); setStart(''); setEnd(''); setPage(1); setCursor(''); setSize(10); setSocialEventType('post'); setSyncedSearchId(null); setViewingSaved(false);
  }
  async function updateTheme(nextTheme: 'light' | 'dark') {
    const previousTheme = theme;
    setTheme(nextTheme);
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    if (!userId) return;
    const nextPreferences = { ...profilePreferences, theme: nextTheme };
    const { error } = await supabase.from('profiles').update({ preferences: nextPreferences, updated_at: new Date().toISOString() }).eq('id', userId);
    if (error) {
      console.error('Unable to save appearance preference:', error);
      setTheme(previousTheme);
      document.documentElement.classList.toggle('dark', previousTheme === 'dark');
      toast.error('Preferensi tampilan gagal disimpan ke database.');
      return;
    }
    setProfilePreferences(nextPreferences);
    toast.success(nextTheme === 'light' ? 'Light mode tersimpan di akun Anda.' : 'Dark mode tersimpan di akun Anda.');
  }
  function openSavedSearch(saved: SavedInstagramSearch) {
    try {
      const params = asRecord(JSON.parse(saved.params_json));
      const payload = asRecord(JSON.parse(saved.response_json));
      const savedPage = Number(params['page']);
      const savedSize = Number(params['size']);
      setPlatform(saved.platform); setAction(saved.action); setJobId(saved.job_id ?? (typeof asRecord(payload['data'])['job_id'] === 'string' ? asRecord(payload['data'])['job_id'] as string : '')); setResult({ http_status: saved.http_status, payload });
      setPreview(false); setViewingSaved(true); setSyncedSearchId(saved.id); setError(''); setRaw(false); setFilter(''); setHistoryOpen(false);
      setKeyword(typeof params['keyword'] === 'string' ? params['keyword'] : '');
      setStart(typeof params['start_date'] === 'string' ? params['start_date'] : '');
      setEnd(typeof params['end_date'] === 'string' ? params['end_date'] : '');
      setSortBy(typeof params['sort_by'] === 'string' ? params['sort_by'] : 'time');
      setSortOrder(typeof params['sort_order'] === 'string' ? params['sort_order'] : 'desc');
      setUsername(typeof params['username'] === 'string' ? params['username'] : '');
      setTargetId(typeof params['target_id'] === 'string' ? params['target_id'] : '');
      setName(typeof params['name'] === 'string' ? params['name'] : '');
      setCursor(typeof params['cursor'] === 'string' ? params['cursor'] : '');
      setPage(Number.isFinite(savedPage) && savedPage > 0 ? savedPage : 1);
      setSize(Number.isFinite(savedSize) && savedSize > 0 ? Math.min(100, savedSize) : 10);
      setSourceName(typeof params['source_name'] === 'string' ? params['source_name'] : ''); setSocialEventType(typeof params['event_type'] === 'string' ? params['event_type'] : 'post');
      setBroadcastStatus(typeof params['status'] === 'string' ? params['status'] : 'transcribed');
      document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
      toast.success('Hasil tersimpan dibuka · 0 kredit baru');
    } catch { toast.error('Data tersimpan tidak dapat dibaca.'); }
  }
  useEffect(() => {
    const savedId = new URLSearchParams(window.location.search).get('savedSearch');
    if (!savedId || !savedSearches.length) return;
    const saved = savedSearches.find(item => item.id === savedId);
    if (saved) { openSavedSearch(saved); window.history.replaceState({}, '', window.location.pathname); }
  }, [savedSearches]);
  async function runSearch(targetPage = page, targetCursor = cursor) {
    if (isSocialRequest && !['tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'twitter'].includes(platform)) { setError('Endpoint Request hanya tersedia untuk platform media sosial.'); return; }
    if ((action === 'request_post' || action === 'request_search_groups') && !keyword.trim()) { setError('Keyword wajib diisi.'); return; }
    if (action === 'request_reply' && !/^https:\/\//i.test(requestUrl.trim())) { setError('Masukkan URL postingan yang valid (https://…).'); return; }
    if (platform === 'threads' && action === 'request_reply') {
      let threadUrl: URL;
      try { threadUrl = new URL(requestUrl.trim()); } catch { setError('Masukkan URL postingan Threads yang valid.'); return; }
      const host = threadUrl.hostname.toLowerCase();
      const validHost = ['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com'].includes(host);
      const validPath = /^\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+\/?$/.test(threadUrl.pathname) || /^\/t\/[A-Za-z0-9_-]+\/?$/.test(threadUrl.pathname);
      if (threadUrl.protocol !== 'https:' || !validHost || !validPath) { setError('Request Search Reply Threads hanya menerima URL postingan Threads, bukan URL TikTok atau platform lain.'); return; }
    }
    if (platform === 'youtube' && action === 'request_reply') {
      let videoUrl: URL;
      try { videoUrl = new URL(requestUrl.trim()); } catch { setError('Masukkan URL video YouTube yang valid.'); return; }
      const host = videoUrl.hostname.toLowerCase();
      const validHost = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host);
      const videoId = host === 'youtu.be' ? videoUrl.pathname.slice(1) : videoUrl.searchParams.get('v') ?? videoUrl.pathname.match(/^\/(?:shorts|live|embed)\/([^/?]+)/)?.[1];
      if (videoUrl.protocol !== 'https:' || !validHost || !videoId || !/^[A-Za-z0-9_-]{6,}$/.test(videoId)) { setError('Request Search Reply YouTube hanya menerima URL video YouTube, bukan URL TikTok atau platform lain.'); return; }
    }
    const maxRequestCount = 300;
    if (isSocialRequest && (!Number.isInteger(requestCount) || requestCount < 1 || requestCount > maxRequestCount)) { setError('Count harus berupa angka antara 1 dan ' + maxRequestCount + '.'); return; }

    if (action === 'request_profile' && !username.trim()) { setError('Username wajib diisi.'); return; }
    if (['request_timeline_group', 'request_members_group'].includes(action) && !targetId.trim()) { setError('Target ID atau URL grup Facebook wajib diisi.'); return; }
    if (post && ['tiktok','instagram','facebook','youtube','threads','twitter'].includes(platform) && !socialEventType.trim()) { setError('Event Type wajib dipilih.'); return; }
    if (start && end && start > end) { setError('Start Date tidak boleh setelah End Date.'); return; }
    if (!user) { setAuthOpen(true); return; }
    setLoading(true); setError(''); if (isSocialRequest) setJobId('');
    try {
      const params = action === 'request_post' || action === 'request_search_groups' ? { keyword: keyword.trim(), count: String(requestCount) } : action === 'request_reply' ? { url: requestUrl.trim(), count: String(requestCount) } : action === 'request_profile' ? { username: username.trim().replace(/^@/, ''), count: String(requestCount) } : ['request_timeline_group', 'request_members_group'].includes(action) ? { target_id: targetId.trim(), count: String(requestCount) } : isBroadcast ? { keyword, source_name: sourceName, source_type: requestPlatform, start_date: start, end_date: end, page: String(targetPage), size: String(size), sort_by: 'time_start', sort_order: sortOrder, status: broadcastStatus } : platform === 'core' && post ? { keyword, platform: corePlatform, event_type: coreEventType, start_date: start, end_date: end, page: String(targetPage), size: String(size), sort_by: sortBy, sort_order: sortOrder } : platform === 'core' ? { platform: corePlatform, username, name, page: String(targetPage), size: String(size) } : post ? { keyword, event_type: platform === 'news' ? 'post' : socialEventType, start_date: start, end_date: end, sort_by: sortBy, sort_order: sortOrder, page: String(targetPage), cursor: targetCursor } : { username, name, page: String(targetPage), size: String(size) };
      const wire = await searchAPI({ data: { platform: requestPlatform, action, params } });
      const response: ApiResult = { http_status: wire.http_status, outbound_ip: wire.outbound_ip, payload: asRecord(JSON.parse(wire.payloadJSON)) };
      setResult(response); setPreview(false); setRaw(isSocialRequest); setPage(targetPage); setCursor(targetCursor); setSyncedSearchId(wire.synced_search_id); setViewingSaved(false);
      const remaining = numberValue(asRecord(response.payload['billing'])['remaining_credits']);
      if (remaining !== null) setCredits(remaining);
      if (response.http_status !== 200) setError(responseError(response));
      else {
        if (!post && username.trim()) setHistory(old => ({ ...old, [platform]: [username.trim(), ...old[platform].filter(u => u !== username.trim())].slice(0, 5) }));
        const count = getItems(response.payload).length;
        const job = asRecord(response.payload['data']);
        const jobIdValue = typeof job['job_id'] === 'string' ? job['job_id'] : null;
        if (isSocialRequest && jobIdValue) setJobId(jobIdValue);
        if (wire.sync_error) toast.warning(`${count} ${isBroadcast ? 'rekaman siaran' : post ? 'postingan' : 'profil'} diterima, tetapi riwayat belum tersimpan.`);
        else if (wire.synced_search_id) {
          await refreshHistory();
          toast.success(isSocialRequest ? `Request diterima · Job ID ${jobIdValue ?? 'tersimpan'}` : `${count} ${isBroadcast ? 'rekaman siaran' : post ? 'postingan' : 'profil'} diterima dan tersimpan`);
        } else toast.success(isSocialRequest ? `Request diterima · Job ID ${jobIdValue ?? 'lihat respons JSON'}` : `${count} ${platform === 'tv' || platform === 'radio' ? 'rekaman siaran' : post ? 'postingan' : 'profil'} diterima`);
      }
    } catch (cause) {
      console.error('Monitoring search request failed:', cause);
      const message = cause instanceof Error ? cause.message : '';
      setError(message && /Sesi login|Unauthorized/i.test(message) ? message : 'Pencarian gagal terhubung ke server. Periksa koneksi, status login, dan konfigurasi SocioAPI, lalu coba lagi.');
    }
    finally { setLoading(false); }
  }
  async function copyJSON(value: unknown = preview ? result.payload : result) {
    try { await navigator.clipboard.writeText(JSON.stringify(value, null, 2)); toast.success('JSON berhasil disalin'); }
    catch { toast.error('Tidak dapat menyalin JSON. Periksa izin clipboard browser.'); }
  }
  if (authLoading || (userId !== null && themeLoading)) return <div className="flex min-h-screen items-center justify-center bg-background"><div className="flex flex-col items-center gap-3 text-muted-foreground"><Loader2 className="animate-spin text-primary" size={28} /><p className="text-sm">Memeriksa sesi akun…</p></div></div>;
  if (!user) return <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
    <AuthDialog open={true} onOpenChange={() => setAuthOpen(true)} user={user} />
  </div>
  return <div className="min-h-screen">
    <AppSidebar
      activeKey={activeSidebarKey}
      credits={credits}
      creditTitle={billingError || [billingDetails?.package_name, billingDetails ? "Used " + billingDetails.current_usage.toLocaleString("en-US") + " / " + billingDetails.monthly_limit.toLocaleString("en-US") : "", billingSyncedAt ? "Updated " + new Date(billingSyncedAt).toLocaleString() : "Not synchronized"].filter(Boolean).join(" · ")}
      footerContent={<>
        <a href="https://socioapi.com/docs" target="_blank" rel="noreferrer" className="sidebar-nav-item"><FileText size={16}/><span>Dokumentasi SocioAPI</span></a>
        <Button variant="ghost" className="sidebar-nav-item" onClick={() => setHelp(true)}><CircleHelp size={16}/><span>Bantuan</span></Button>
        <Button variant="ghost" className="sidebar-nav-item" onClick={() => setAuthOpen(true)}><UserRound size={16}/><span>{user ? 'Akun workspace' : 'Masuk'}</span></Button>
      </>}
    >
      <div className="sidebar-platforms">
        <div className="sidebar-section-heading"><Globe2 size={13}/><span>PLATFORM COVERAGE</span></div>
        <div className="sidebar-source-count">9 supported sources</div>
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:tiktok') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('tiktok', 'search_post')} disabled={loading}><Music2 size={16}/><span>TikTok</span><span className="sidebar-supported">●</span></Button>
        {platform === 'tiktok' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu TikTok">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tiktok', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tiktok', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tiktok', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tiktok', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tiktok', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:instagram') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('instagram', 'search_post')} disabled={loading}><Instagram size={16}/><span>Instagram</span><span className="sidebar-supported">●</span></Button>
        {platform === 'instagram' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu Instagram">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('instagram', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('instagram', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('instagram', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('instagram', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('instagram', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:facebook') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('facebook', 'search_post')} disabled={loading}><Facebook size={16}/><span>Facebook</span><span className="sidebar-supported">●</span></Button>
        {platform === 'facebook' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu Facebook">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_search_groups') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_search_groups')} disabled={loading}><Zap size={14}/><span>Request Search Groups</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_timeline_group') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_timeline_group')} disabled={loading}><Zap size={14}/><span>Request Timeline Group</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_members_group') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('facebook', 'request_members_group')} disabled={loading}><Zap size={14}/><span>Request Members Group</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:youtube') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('youtube', 'search_post')} disabled={loading}><Youtube size={16}/><span>YouTube</span><span className="sidebar-supported">●</span></Button>
        {platform === 'youtube' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu YouTube">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('youtube', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('youtube', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Channel / Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('youtube', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('youtube', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('youtube', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:threads') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('threads', 'search_post')} disabled={loading}><AtSign size={16}/><span>Threads</span><span className="sidebar-supported">●</span></Button>
        {platform === 'threads' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu Threads">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('threads', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('threads', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('threads', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('threads', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('threads', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:twitter') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('twitter', 'search_post')} disabled={loading}><AtSign size={16}/><span>X / Twitter</span><span className="sidebar-supported">●</span></Button>
        {platform === 'twitter' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu X Twitter">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('twitter', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('twitter', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Search Profile</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('twitter', 'request_post')} disabled={loading}><Zap size={14}/><span>Request Search Post</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_reply') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('twitter', 'request_reply')} disabled={loading}><Zap size={14}/><span>Request Search Reply</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:request_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('twitter', 'request_profile')} disabled={loading}><Zap size={14}/><span>Request Search Profile</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:news') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('news', 'search_post')} disabled={loading}><Newspaper size={16}/><span>News</span><span className="sidebar-supported">●</span></Button>
        {platform === 'news' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu News">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('news', 'search_post')} disabled={loading}><FileText size={14}/><span>Search Articles</span></Button>
        </div>}
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:tv') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('tv', 'search_post')} disabled={loading}><Radio size={16}/><span>TV Broadcast</span></Button>
        {platform === 'tv' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu TV Broadcast">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('tv', 'search_post')} disabled={loading}><Radio size={14}/><span>Search Broadcast</span></Button>
        </div>}
        <div className="sidebar-platform-submenu" aria-label="TV Station List">
          <Link to="/tv-station-list" className="sidebar-submenu-item">
            <Tv size={14}/><span>TV Station List</span><ArrowUpRight size={12} className="ml-auto opacity-60"/>
          </Link>
        </div>
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:radio') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('radio', 'search_post')} disabled={loading}><Radio size={16}/><span>Radio Broadcast</span></Button>
        {platform === 'radio' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu Radio Broadcast">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:' + platform + ':action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('radio', 'search_post')} disabled={loading}><Radio size={14}/><span>Search Broadcast</span></Button>
        </div>}
        <div className="sidebar-platform-submenu" aria-label="Radio Station List">
          <Link to="/radio-station-list" className="sidebar-submenu-item">
            <Radio size={14}/><span>Radio Station List</span><ArrowUpRight size={12} className="ml-auto opacity-60"/>
          </Link>
        </div>
        <Button variant="ghost" className={`sidebar-platform-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:core') ? 'sidebar-platform-active' : ''}`} onClick={() => changeMode('core', 'search_post')} disabled={loading}><Layers size={16}/><span>SOCIOAPI Core</span></Button>
        {platform === 'core' && !statusCheckMode && <div className="sidebar-platform-submenu" aria-label="Menu SOCIOAPI Core">
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:core:action:search_post') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('core', 'search_post')} disabled={loading}><FileText size={14}/><span>Post Omnichannel</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:core:action:search_profile') ? 'sidebar-submenu-active' : ''}`} onClick={() => changeMode('core', 'search_profile')} disabled={loading}><UserRound size={14}/><span>Profile Omnichannel</span></Button>
          <Button type="button" variant="ghost" className={`sidebar-submenu-item ${isSidebarItemActive(activeSidebarKey, 'route:/:platform:core:action:broadcast') ? 'sidebar-submenu-active' : ''}`} onClick={() => { changeMode('core', 'search_post'); setCoreBroadcastMode(true); }} disabled={loading}><Radio size={14}/><span>TV/Radio Broadcast</span></Button>
        </div>}
        <Button type="button" variant="ghost" className={`sidebar-platform-item sidebar-status-item ${isSidebarItemActive(activeSidebarKey, 'route:/:status-check') ? 'sidebar-platform-active' : ''}`} onClick={() => { setStatusCheckMode(true); setResult(emptyResult()); setError(''); }} disabled={loading || statusLoading} aria-current={statusCheckMode ? 'page' : undefined}><Activity size={16}/><span>Check Status Request Data</span></Button>
      </div>
    </AppSidebar>
    <div className="app-main">
      <header className="topbar"><div className="flex min-w-0 items-center gap-3"><div className="hidden items-center gap-2.5 text-[11px] xl:flex"><span className="text-muted-foreground">Workspace</span><ChevronRight size={12} className="text-muted-foreground" /><span className="font-semibold">Social Monitoring</span></div></div><div className="flex items-center gap-4"><span className="hidden items-center gap-1.5 text-[10px] text-muted-foreground sm:flex"><ShieldCheck size={13} className="text-primary" /> Secure connection</span><Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={theme === 'light' ? 'Aktifkan dark mode' : 'Aktifkan light mode'} title={theme === 'light' ? 'Aktifkan dark mode' : 'Aktifkan light mode'} onClick={() => void updateTheme(theme === 'light' ? 'dark' : 'light')}><span className="sr-only">{theme === 'light' ? 'Aktifkan dark mode' : 'Aktifkan light mode'}</span>{theme === 'light' ? <Moon /> : <Sun />}</Button><Button variant="ghost" size="icon" className="text-muted-foreground" aria-label="Notifikasi" title="Notifikasi" onClick={() => setNotifications(true)}><Bell /></Button><div className="h-5 border-l border-border" /><Button variant="ghost" size="icon" className="rounded-full bg-secondary text-[10px]" aria-label="Akun workspace" onClick={() => setAuthOpen(true)}>{user ? user.slice(0, 2).toUpperCase() : 'SC'}</Button></div></header>
      <main className="dashboard" id="dashboard">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><div className="mb-1.5 flex items-center gap-2"><h1 className="page-heading">SocioScope</h1><span className="mt-1 rounded border border-border bg-card px-2 py-0.5 text-[9px] font-semibold text-muted-foreground">MONITORING</span></div><h2 className="text-[12px] text-muted-foreground">Social Media Monitoring <span className="px-1.5 text-border">/</span> Multi-platform intelligence</h2></div><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" onClick={runConnectionCheck} disabled={checkingConnection || loading} className="h-9 gap-2 text-[10px]"><Activity size={14} />{checkingConnection ? 'Memeriksa…' : 'Uji koneksi'}</Button>{connectionCheck && <span className="max-w-[260px] text-[10px] text-muted-foreground" title={connectionCheck.outbound_ip ? `Outbound IP: ${connectionCheck.outbound_ip}` : undefined}>{connectionCheck.message}{connectionCheck.host_status !== null ? ` (HTTP ${connectionCheck.host_status})` : ''}{!connectionCheck.key_configured ? ' · API key belum ada' : ' · API key terdeteksi'} · Outbound IP: {connectionCheck.outbound_ip ?? 'tidak terdeteksi'}</span>}</div></div>
        
        
        {statusCheckMode ? <section className="mt-7 max-w-4xl rounded-xl border border-border bg-card p-5 sm:p-7" aria-labelledby="request-status-heading">
          <div className="flex items-start gap-3"><div className="rounded-lg bg-primary/10 p-3 text-primary"><Activity size={22}/></div><div><h2 id="request-status-heading" className="text-lg font-bold">Check Status Request Data</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Pantau event job SocioAPI Core melalui koneksi Server-Sent Events (SSE). Kosongkan Last Event ID untuk memeriksa event terbaru.</p></div></div>
          <form className="mt-6 space-y-4" onSubmit={async event => { event.preventDefault(); if (!user) { setAuthOpen(true); return; } setStatusLoading(true); setStatusMessage('Membuka stream SocioAPI…'); setStatusEvents([]); try { const response = await fetchRequestStatus({ data: { last_event_id: lastEventId.trim() } }); setStatusHttp(response.http_status); setStatusMessage(response.message); setStatusEvents(response.events); if (!response.ok) toast.error(`SocioAPI HTTP ${response.http_status}: ${response.message}`); else toast.success(response.message); } catch (cause) { const message = cause instanceof Error ? cause.message : 'Gagal memeriksa status request.'; setStatusMessage(message); toast.error(message); } finally { setStatusLoading(false); } }}>
            <Field label="Last Event ID (opsional)"><Input value={lastEventId} onChange={event => setLastEventId(event.target.value)} placeholder="Masukkan Last-Event-ID untuk melanjutkan stream" /></Field>
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={statusLoading} className="gap-2">{statusLoading ? <Loader2 className="animate-spin" size={15}/> : <Activity size={15}/>} {statusLoading ? 'Memeriksa stream…' : 'Check Request Status'}</Button><Button type="button" variant="outline" onClick={() => { setLastEventId(''); setStatusEvents([]); setStatusMessage(''); setStatusHttp(null); }} disabled={statusLoading}>Clear</Button></div>
          </form>
          {statusMessage && <div className="mt-5 rounded-lg border border-border bg-muted/30 p-3"><div className="flex items-center gap-2 text-xs font-semibold">{statusHttp !== null ? `HTTP ${statusHttp}` : 'Status'} <span className="font-normal text-muted-foreground">· {statusMessage}</span></div></div>}
          {statusEvents.length > 0 && <div className="mt-5 space-y-3"><h3 className="text-sm font-semibold">Stream Events ({statusEvents.length})</h3>{statusEvents.map((item,index) => <article key={item.id ?? `${item.event}-${index}`} className="rounded-lg border border-border p-4"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">{item.event}</span>{item.id && <code className="break-all text-[10px] text-muted-foreground">ID: {item.id}</code>}</div><pre className="overflow-x-auto whitespace-pre-wrap break-words text-[11px] leading-5">{JSON.stringify(item.data,null,2)}</pre></article>)}</div>}
          {!statusEvents.length && statusMessage && statusHttp === 200 && <p className="mt-4 text-xs text-muted-foreground">Belum ada event yang diterima pada jendela koneksi ini. Coba lagi atau masukkan Last Event ID untuk resync.</p>}
          <div className="mt-8 border-t border-border pt-6">
            <div className="flex items-start gap-3"><div className="rounded-lg bg-primary/10 p-3 text-primary"><Search size={20}/></div><div><h3 className="text-base font-bold">Check Detail Status Request Data</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Buka SSE untuk satu job tertentu melalui <code>/api/v1/social-media/job/{'{job_id}'}/stream</code>. Masukkan Job ID dari proses Fetch New Data.</p></div></div>
            <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={async event => {
              event.preventDefault();
              if (!user) { setAuthOpen(true); return; }
              if (!jobId.trim()) { setJobStreamMessage('Job ID wajib diisi.'); return; }
              setJobStreamLoading(true); setJobStreamEvents([]); setJobStreamMessage('Menghubungkan ke stream detail job…'); setJobStreamHttp(null);
              try {
                const response = await fetchJobStream({ data: { job_id: jobId.trim() } });
                setJobStreamHttp(response.http_status); setJobStreamMessage(response.message); setJobStreamEvents(response.events);
                if (!response.ok) toast.error(`SocioAPI HTTP ${response.http_status}: ${response.message}`);
                else toast.success(response.message);
              } catch (cause) {
                const message = cause instanceof Error ? cause.message : 'Gagal memeriksa detail job.';
                setJobStreamMessage(message); toast.error(message);
              } finally { setJobStreamLoading(false); }
            }}>
              <div className="min-w-0 flex-1"><Field label="Job ID *"><Input value={jobId} onChange={event => setJobId(event.target.value)} placeholder="Contoh: job_123 atau UUID job aktual" maxLength={200}/></Field></div>
              <div className="flex flex-wrap gap-2"><Button type="submit" disabled={jobStreamLoading || !jobId.trim()} className="gap-2">{jobStreamLoading ? <Loader2 className="animate-spin" size={15}/> : <Activity size={15}/>} {jobStreamLoading ? 'Memeriksa detail…' : 'Check Detail Status'}</Button><Button type="button" variant="outline" disabled={jobStreamLoading} onClick={() => { setJobId(''); setJobStreamEvents([]); setJobStreamMessage(''); setJobStreamHttp(null); }}>Clear</Button></div>
            </form>
            {jobStreamMessage && <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3 text-xs"><strong>{jobStreamHttp !== null ? `HTTP ${jobStreamHttp}` : 'Status'}</strong><span className="ml-2 text-muted-foreground">{jobStreamMessage}</span></div>}
            {jobStreamEvents.length > 0 && <div className="mt-4 space-y-3"><h4 className="text-sm font-semibold">Job Stream Events ({jobStreamEvents.length})</h4>{jobStreamEvents.map((item,index) => <article key={item.id ?? `${item.event}-${index}`} className="rounded-lg border border-border p-4"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">{item.event}</span>{item.id && <code className="break-all text-[10px] text-muted-foreground">ID: {item.id}</code>}</div><pre className="overflow-x-auto whitespace-pre-wrap break-words text-[11px] leading-5">{JSON.stringify(item.data,null,2)}</pre></article>)}</div>}
            {!jobStreamEvents.length && jobStreamHttp === 200 && <p className="mt-3 text-xs text-muted-foreground">Belum ada event detail yang diterima pada jendela koneksi ini.</p>}
          </div>
        </section> : <>


        
        {platform === 'core' && <p className="mt-3 rounded-md border border-primary/20 bg-success-soft px-4 py-3 text-[11px] text-muted-foreground">SOCIOAPI Core menyediakan Post Omnichannel <code>/api/v1/events/search</code> dan Profile Omnichannel <code>/api/v1/senders/search</code>. Untuk profil, platform dapat dikosongkan agar mencari lintas platform.</p>}{platform === 'news' && <p className="mt-3 rounded-md border border-primary/20 bg-success-soft px-4 py-3 text-[11px] text-muted-foreground">News mendukung Search Articles melalui endpoint <code>/api/v1/events/news/search</code>. Search Profile tidak tersedia untuk platform ini.</p>}
        <section className="mt-7 border-b border-border pb-7" aria-label="Form pencarian"><form onSubmit={event => { event.preventDefault(); void runSearch(); }}>
          {isSocialRequest ? <><div className="tiktok-request-form grid grid-cols-1 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(110px,.3fr)] lg:grid-cols-[minmax(0,1fr)_minmax(120px,.28fr)_auto]">{(action === 'request_post' || action === 'request_search_groups') && <Field label="Keyword *"><Input className="search-input" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="Contoh: trending" /></Field>}{action === 'request_reply' && <Field label={`URL Postingan ${socialPlatformLabel(platform)} *`}><Input className="search-input" value={requestUrl} onChange={e => setRequestUrl(e.target.value)} placeholder={platform === 'facebook' ? "https://www.facebook.com/username/posts/…" : platform === 'instagram' ? "https://www.instagram.com/p/…" : platform === 'twitter' ? "https://x.com/username/status/…" : platform === 'youtube' ? "https://www.youtube.com/watch?v=…" : platform === 'threads' ? "https://www.threads.net/@user/post/…" : "https://www.tiktok.com/@user/video/…"} /></Field>}{action === 'request_profile' && <Field label={`Username ${socialPlatformLabel(platform)} *`}><Input className="search-input" value={username} onChange={e => setUsername(e.target.value)} placeholder={`contoh: username_${platform}`} /></Field>}{['request_timeline_group', 'request_members_group'].includes(action) && <Field label="Facebook Group Target ID / URL *"><Input className="search-input" value={targetId} onChange={e => setTargetId(e.target.value)} placeholder="ID grup atau https://www.facebook.com/groups/..." /></Field>}<Field label={`Count (maks. 300)`}><Input className="search-input" type="number" min={1} max={300} value={requestCount} onChange={e => setRequestCount(Math.min(300, Math.max(1,Number(e.target.value))))}/></Field><Button type="submit" className="h-[43px]" disabled={loading}>{loading ? <Loader2 className="animate-spin"/> : <Zap/>}Proses Request</Button></div><p className="mt-3 text-[10px] text-muted-foreground">Request akan membuat job SocioAPI dan mengembalikan Job ID. Setelah itu buka menu Check Status Request Data untuk memantau prosesnya. API key hanya dikirim dari backend.</p></> : post ? <><div className="flex items-end gap-3"><div className="min-w-0 flex-1"><Field label="Keyword / Hashtag (opsional)"><div className="relative"><Hash size={15} className="absolute left-3.5 top-3.5 text-muted-foreground" /><Input aria-label="Keyword / Hashtag" className="search-input pl-10" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="Masukkan keyword atau hashtag" /></div></Field></div><Button type="submit" className="h-[43px] px-5 text-[11px]" disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : <Search />}<span className="hidden sm:inline">Run {platform === 'tv' || platform === 'radio' ? 'Broadcast Search' : platform === 'news' ? 'Search Articles' : platform === 'core' ? 'Post Omnichannel' : 'Search Post'}</span><span className="sm:hidden">Search</span></Button></div>
          <div className="filter-grid mt-5">{['tiktok','instagram','facebook','youtube','threads','twitter'].includes(platform) && <Field label="Event Type *"><select aria-label="Event Type" className="select-input" value={socialEventType} onChange={e => setSocialEventType(e.target.value)}><option value="post">Post</option><option value="reply">Reply</option></select></Field>}{platform === 'core' && <><Field label="Platform (opsional)"><select aria-label="Core platform" className="select-input" value={corePlatform} onChange={e => setCorePlatform(e.target.value)}><option value="">All platforms</option><option value="twitter">X / Twitter</option><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="news">News</option></select></Field><Field label="Event Type (opsional)"><select aria-label="Core event type" className="select-input" value={coreEventType} onChange={e => setCoreEventType(e.target.value)}><option value="">All event types</option><option value="post">Post</option><option value="reply">Reply</option></select></Field><Field label="Size"><Input aria-label="Size" className="search-input h-10" type="number" min={1} max={200} value={size} onChange={e => setSize(Math.min(200, Math.max(1, Number(e.target.value))))} /></Field></>}{(isBroadcast) && <><Field label="Jenis Sumber"><select aria-label="Jenis Sumber" className="select-input" value={requestPlatform === 'radio' ? 'radio' : 'tv'} onChange={e => setCoreBroadcastType(e.target.value as 'tv' | 'radio')} disabled={platform !== 'core'}><option value="tv">TV</option><option value="radio">Radio</option></select></Field><Field label="Nama Stasiun / Kanal"><Input aria-label="Nama Stasiun / Kanal" className="search-input h-10" value={sourceName} onChange={e => setSourceName(e.target.value)} placeholder={requestPlatform === 'tv' ? 'contoh: kompas_tv' : 'contoh: trijaya_104.6_fm'} /></Field><Field label="Status Transkripsi"><select aria-label="Status Transkripsi" className="select-input" value={broadcastStatus} onChange={e => setBroadcastStatus(e.target.value)}><option value="transcribed">Transcribed</option><option value="pending">Pending</option></select></Field><Field label="Size"><Input aria-label="Size" className="search-input h-10" type="number" min={1} max={100} value={size} onChange={e => setSize(Math.min(100, Math.max(1, Number(e.target.value))))} /></Field></>}<Field label="Start Date"><Input aria-label="Start Date" className="search-input h-10" type="date" value={start} onChange={e => setStart(e.target.value)} /></Field><Field label="End Date"><Input aria-label="End Date" className="search-input h-10" type="date" value={end} onChange={e => setEnd(e.target.value)} /></Field>{!isBroadcast && <Field label="Sort By"><select aria-label="Sort By" className="select-input" value={sortBy} onChange={e => setSortBy(e.target.value)}><option value="time">Time</option><option value="engagement">Engagement</option></select></Field>}<Field label="Sort Order"><select aria-label="Sort Order" className="select-input" value={sortOrder} onChange={e => setSortOrder(e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></Field><Field label="Page"><Input aria-label="Page" className="search-input h-10 font-mono" type="number" min={1} value={page} onChange={e => setPage(Math.max(1, Number(e.target.value)))} /></Field>{!isBroadcast && <Field label="Cursor"><Input aria-label="Cursor" className="search-input h-10 font-mono" value={cursor} onChange={e => setCursor(e.target.value)} placeholder="Optional cursor" /></Field>}</div></> : <><div className="grid grid-cols-2 items-end gap-4 lg:grid-cols-[2fr_2fr_.6fr_.6fr_auto]"><Field label="Username"><Input aria-label="Username" className="search-input" value={username} onChange={e => setUsername(e.target.value)} placeholder="contoh: nadiaputri" /></Field><Field label="Name"><Input aria-label="Name" className="search-input" value={name} onChange={e => setName(e.target.value)} placeholder="Nama profil" /></Field><Field label="Page"><Input aria-label="Page" className="search-input" type="number" min={1} value={page} onChange={e => setPage(Math.max(1, Number(e.target.value)))} /></Field><Field label="Size"><Input aria-label="Size" className="search-input" type="number" min={1} max={100} value={size} onChange={e => setSize(Math.min(100, Math.max(1, Number(e.target.value))))} /></Field><Button type="submit" className="h-[43px] text-[11px]" disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : <Search />}Run Search Profile</Button></div>{platform === 'core' && <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3"><Field label="Platform (opsional)"><select aria-label="Core profile platform" className="select-input" value={corePlatform} onChange={e => setCorePlatform(e.target.value)}><option value="">All platforms</option><option value="twitter">X / Twitter</option><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="threads">Threads</option></select></Field></div>}{history[platform].length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-[10px] text-muted-foreground">Riwayat akun</span>{history[platform].map(account => <Button key={account} size="sm" variant="secondary" type="button" onClick={() => setUsername(account)}>@{account}</Button>)}</div>}</>}
        </form>{isSocialRequest && jobId && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3"><div className="min-w-0"><p className="text-[10px] font-semibold text-primary">SocioAPI Job ID</p><code className="break-all text-[11px]">{jobId}</code></div><Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(jobId).then(() => toast.success('Job ID disalin')).catch(() => toast.error('Tidak dapat menyalin Job ID.')); }}><Copy size={13}/>Salin Job ID</Button></div>}{error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"><CircleHelp size={15} className="shrink-0" />{error}</div>}</section>
        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan pencarian">
          <div className="kpi-card"><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>Hasil di Halaman Ini</span><FileText size={14} /></div><div className="kpi-number">{items.length}</div><p className="mt-2 text-[9px] text-muted-foreground">{isSocialRequest ? 'Job request yang dibuat' : post ? 'Postingan' : 'Profil'} yang benar-benar dikembalikan</p></div>
          <div className="kpi-card"><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>Total Halaman</span><Layers size={14} /></div><div className="kpi-number">{isSocialRequest ? 'Job' : display(pagination['current_page'])}<span className="ml-2 text-[11px] font-normal text-muted-foreground">{isSocialRequest ? 'request' : 'current page'}</span></div><p className="mt-2 text-[9px] text-muted-foreground">{display(pagination['page_size'])} items per page</p></div>
          <div className="kpi-card"><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>Total Seluruh Halaman</span><Copy size={14} /></div><div className="kpi-number">{display(pagination['total_pages'])}</div><p className="mt-2 text-[9px] text-muted-foreground">Halaman tersedia</p></div>
          <div className="kpi-card"><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>Status HTTP & Latensi</span><Activity size={14} /></div><div className={`mt-4 flex items-center gap-2 text-[22px] font-semibold ${result.http_status === 200 ? 'text-primary' : 'text-destructive'}`}><span className="status-dot" />{preview ? 'Preview' : viewingSaved ? 'Saved' : `${result.http_status} ${result.http_status === 200 ? 'OK' : 'Error'}`}</div><p className="mt-2 flex items-center gap-1.5 text-[9px] text-muted-foreground"><Clock3 size={10} />{latencyDisplay(asRecord(result.payload['time'])['value'])}<span className="mx-1">·</span>{viewingSaved ? `0 kredit baru · ${display(used)} kredit awal` : `${display(used)} kredit terpakai`}</p></div>
        </section>
        <section className="mt-8" id="results" aria-label="Hasil pencarian"><div className="results-heading"><div className="view-tabs"><Button variant="ghost" className={`view-tab ${!raw ? 'selected' : ''}`} onClick={() => setRaw(false)}><FileText />{isSocialRequest ? 'Request Job' : platform === 'tv' || platform === 'radio' ? 'Broadcast' : post ? 'Postingan' : 'Profile'} {platformName}<span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">{items.length}</span></Button><Button variant="ghost" className={`view-tab ${raw ? 'selected' : ''}`} onClick={() => setRaw(true)}><Code2 /><span className="hidden sm:inline">Raw JSON Response</span><span className="sm:hidden">JSON</span></Button></div><div className="flex items-center gap-3"><div className="relative"><Search size={12} className="absolute left-2.5 top-2.5 text-muted-foreground" /><Input aria-label="Search results" className="h-8 w-[140px] bg-card pl-8 text-[10px] lg:w-[190px]" placeholder="Search results..." value={filter} onChange={e => setFilter(e.target.value)} /></div><Button variant="outline" size="sm" className="bg-card text-[10px]" onClick={() => copyJSON()}><Copy />Copy JSON</Button></div></div>
          <div className="mb-4 mt-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] text-muted-foreground">Menampilkan <span className="font-semibold text-foreground">{filtered.length}</span> dari {display(pagination['total_items'])} {(platform === 'tv' || platform === 'radio') ? 'rekaman siaran' : post ? 'postingan' : 'profil'}{post && <> untuk <span className="font-semibold text-foreground">“{keyword}”</span></>}</p><span className="flex items-center gap-1.5 text-[9px] text-muted-foreground">{preview ? <><span className="status-dot text-instagram" />Data contoh · 0 kredit</> : viewingSaved ? <><Database size={11} className="text-primary" />Data tersimpan · 0 kredit baru</> : <><span className="status-dot text-primary" />Respons SocioAPI{syncedSearchId ? ' · Tersimpan' : ''}</>}</span></div>
          {loading ? <div role="status" className="empty-state"><Loader2 className="mx-auto mb-4 animate-spin text-primary" />Mencari {platform === 'tv' || platform === 'radio' ? 'rekaman siaran' : post ? 'postingan' : 'profil'} {platformName}…</div> : <><pre className={`raw-json ${raw ? '' : 'hidden'}`} aria-hidden={!raw}>{JSON.stringify(preview ? result.payload : result, null, 2)}</pre><div className={raw ? 'hidden' : 'grid grid-cols-1 gap-4 xl:grid-cols-2'} aria-hidden={raw}>{filtered.length > 0 ? filtered.map((item, i) => <ResultCard key={`${display(item['original_id'] ?? item['post_id'] ?? item['id'])}-${i}`} item={item} index={i} platform={requestPlatform} action={action} onInspect={setInspect} onViewDetail={openPostDetail} allowDetail={!preview} />) : <div className="empty-state xl:col-span-2"><Search className="mx-auto mb-3 text-muted-foreground" /><h3 className="text-sm font-semibold">{error ? 'Pencarian belum berhasil' : 'Tidak ada hasil ditemukan'}</h3><p className="mt-2 text-xs text-muted-foreground">{error ? 'Periksa pesan di atas dan coba kembali.' : filter ? 'Coba kata lain pada filter pencarian.' : !preview ? `${emptyResultsMessage(result.payload)} Request berhasil, tetapi tidak ada item untuk ditampilkan.` : 'Coba keyword atau akun lain.'}</p></div>}</div></>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] text-muted-foreground">Page <span className="text-foreground">{currentPage}</span> of {display(totalPages)}</span><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" className="text-[10px]" disabled={loading || preview || items.length === 0 || currentPage <= 1} onClick={() => runSearch(currentPage - 1, '')}><ArrowLeft />Prev Page</Button><Button variant="outline" size="sm" className="text-[10px]" disabled={loading || preview || items.length === 0 || totalPages === null || currentPage >= totalPages} onClick={() => runSearch(currentPage + 1, '')}>Next Page<ArrowRight /></Button>{post && <Button variant="ghost" size="sm" className="text-[10px] text-primary" disabled={loading || preview || items.length === 0 || !nextCursor} onClick={() => { if (nextCursor) void runSearch(currentPage + 1, nextCursor); }}>Use Next Cursor<ArrowRight /></Button>}</div></div>
        </section>
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-5"><span className="footer-note">SocioScope <span className="mx-2">/</span> Social Media Monitoring</span><span className="footer-note flex items-center gap-2"><ShieldCheck size={11} /> Powered by SocioAPI <span className="mx-1">·</span> v1.0</span></footer>
        </>}
      </main>
    </div>
    <PostDetailDialog open={detailOpen} onOpenChange={setDetailOpen} platform={detailPlatform} postId={detailPostId} httpStatus={detailHttpStatus} loading={detailLoading} error={detailError} payload={detailPayload} creditsUsed={detailCredits} />
    <Dialog open={inspect !== null} onOpenChange={open => { if (!open) setInspect(null); }}><DialogContent className="max-w-2xl"><DialogTitle>Inspect Item JSON</DialogTitle><DialogDescription>Respons asli item {platformName}</DialogDescription><pre className="raw-json max-h-[60vh]">{JSON.stringify(inspect, null, 2)}</pre><Button variant="outline" onClick={() => copyJSON(inspect)}><Copy />Copy JSON</Button></DialogContent></Dialog>
    <AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={user} />
    <Dialog open={historyOpen} onOpenChange={setHistoryOpen}><DialogContent className="max-w-2xl"><DialogTitle>Saved monitoring searches</DialogTitle><DialogDescription>Buka hasil tersimpan tanpa memanggil SocioAPI atau menggunakan kredit baru.</DialogDescription><div className="flex justify-end"><Button variant="ghost" size="sm" className="text-[10px]" disabled={historyLoading} onClick={() => void refreshHistory()}><RefreshCw className={historyLoading ? 'animate-spin' : ''} />Refresh</Button></div>{historyLoading && savedSearches.length === 0 ? <div role="status" className="py-10 text-center text-xs text-muted-foreground"><Loader2 className="mx-auto mb-3 animate-spin text-primary" />Memuat riwayat tersimpan…</div> : savedSearches.length > 0 ? <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">{savedSearches.map(saved => <button type="button" key={saved.id} className="w-full rounded-md border border-border bg-card p-4 text-left transition-colors hover:border-primary/50" onClick={() => openSavedSearch(saved)}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-[12px] font-semibold">{saved.platform.toUpperCase()} · {savedActionLabel(saved.action)} · {savedQuery(saved)}</p><p className="mt-1.5 text-[10px] text-muted-foreground">{dateWIB(saved.created_at)} · {saved.result_count} hasil{saved.job_id ? ` · Job ${saved.job_id}` : ''} · {saved.sync_status === 'failed' ? 'Gagal' : 'Tersimpan'}</p></div><span className="shrink-0 rounded border border-primary/20 bg-success-soft px-2 py-1 font-mono text-[9px] text-primary">{display(saved.credits_used)} kredit</span></div></button>)}</div> : <div className="rounded-md border border-dashed border-border py-10 text-center"><Database className="mx-auto mb-3 text-muted-foreground" /><p className="text-xs font-semibold">Belum ada pencarian tersimpan</p><p className="mt-2 text-[11px] text-muted-foreground">Pencarian berhasil dari semua platform akan tersimpan di riwayat akun Anda.</p></div>}</DialogContent></Dialog>
    <Dialog open={help} onOpenChange={setHelp}><DialogContent><DialogTitle>Bantuan SocioScope</DialogTitle><DialogDescription>Informasi pencarian dan data</DialogDescription><div className="space-y-4 text-sm text-muted-foreground"><p>Pilih TikTok, Instagram, Facebook, YouTube, Threads, X / Twitter, News, TV Broadcast, atau Radio Broadcast. News mendukung pencarian artikel berdasarkan keyword; platform sosial mengikuti dukungan Search Post dan Search Profile masing-masing; TV dan Radio memakai Broadcast Search.</p><p>Data contoh tidak menggunakan kredit. Pencarian nyata memerlukan akun dan menggunakan saldo SocioAPI.</p><p>N/A berarti data tidak tersedia. Engagement, views, dan reach ditampilkan secara terpisah. Waktu posting menggunakan WIB.</p></div></DialogContent></Dialog>
    <Dialog open={notifications} onOpenChange={setNotifications}><DialogContent><DialogTitle>Notifikasi</DialogTitle><DialogDescription>Aktivitas pencarian saat ini</DialogDescription><p className="py-5 text-sm text-muted-foreground">{error || (preview ? 'Belum ada aktivitas pencarian. Form siap diisi secara manual.' : `Pencarian ${platformName} selesai dengan status HTTP ${result.http_status}.`)}</p></DialogContent></Dialog>
    <Toaster theme={theme} />
  </div>;
}
