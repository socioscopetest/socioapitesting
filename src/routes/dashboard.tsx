import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Activity, RefreshCw, Coins, Database, Globe2, CircleAlert, CheckCircle2, Loader2, ExternalLink, Zap, Wifi, ShieldCheck, UserRound } from 'lucide-react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { listMonitoringSearches, deleteMonitoringSearch } from '@/features/monitoring/history.functions';
import { getSocioAPIBilling, checkSocioAPIHost } from '@/features/monitoring/search.functions';
import { listIntegrationRegistry, updateIntegrationMode, getOperationalDashboard } from '@/features/monitoring/integration.functions';
import { asRecord, display, type SavedInstagramSearch, type Platform, type Action } from '@/features/monitoring/data';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const Route = createFileRoute('/dashboard')({
  head: () => ({ meta: [
    { title: 'Usage and Connection — SocioScope' },
    { name: 'description', content: 'Pusat kendali penggunaan, aktivitas, koneksi, dan kapasitas SocioScope.' },
  ] }),
  component: DashboardPage,
});

const PAGE_SIZE = 10;
const platforms: Platform[] = ['instagram', 'tiktok', 'twitter', 'facebook', 'youtube', 'threads', 'news', 'tv', 'radio', 'core'];
const integrationPurpose: Record<string, string> = { socioapi: 'Social monitoring, profile/post search, News, TV/Radio', supabase: 'Authentication, database, user data, storage', gemini: 'AI text generation and analysis', openai: 'GPT-based generation and analysis', decodo: 'Google News / web data retrieval', apify: 'Actor-based scraping / Digest Apify' };

function queryLabel(item: SavedInstagramSearch) {
  try {
    const params = asRecord(JSON.parse(item.params_json));
    return display(params['keyword'] ?? params['username'] ?? params['name'] ?? params['url'] ?? params['source_name']);
  } catch { return 'Pencarian'; }
}
function actionLabel(action: Action) {
  return ({
    search_post: 'Search Post', search_profile: 'Search Profile', request_post: 'Request Search Post',
    request_reply: 'Request Search Reply', request_profile: 'Request Search Profile',
    request_search_groups: 'Request Search Groups', request_timeline_group: 'Request Timeline Group',
    request_members_group: 'Request Members Group',
  } as Record<Action, string>)[action];
}
function formatBytes(value: number) { if (value < 1024) return `${value} B`; const units = ['KB','MB','GB','TB']; let size = value / 1024; let unit = 0; while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; } return `${size.toFixed(2)} ${units[unit]}`; }
function formatDate(value: string) {
  return new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
}
function statusLabel(item: SavedInstagramSearch) {
  return item.sync_status === 'failed' || item.http_status >= 400 ? 'Failed' : 'Success';
}

function DashboardPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [recent, setRecent] = useState<SavedInstagramSearch[]>([]);
  const [saved, setSaved] = useState<SavedInstagramSearch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [platform, setPlatform] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [billing, setBilling] = useState<{remaining_credits:number;monthly_limit:number;current_usage:number;package_name:string|null}|null>(null);
  const [billingAt, setBillingAt] = useState<string | null>(null);
  const [billingError, setBillingError] = useState('');
  const [connection, setConnection] = useState<{reachable:boolean;key_configured:boolean;host_status:number|null;outbound_ip:string|null;message:string}|null>(null);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview'|'saved'>('overview');
  const [integrations, setIntegrations] = useState<{provider:string;mode:'on'|'off'|'paused';updated_at:string}[]>([]);
  const [operations, setOperations] = useState<{capacity:{database_bytes:number;storage_bytes:number;storage_objects:number}|null;activity:Array<{id:string;provider:string;operation:string;status:string;started_at:string;duration_ms:number|null;http_status:number|null;credits_used:number|null;result_count:number|null;error_message:string|null}>;active:Array<{id:string;provider:string;operation:string;status:string;started_at:string}>;metrics:{window_days:number;total_requests:number;successful:number;failed:number;in_progress:number;credits_used:number;input_tokens:number;output_tokens:number;by_provider:Record<string,{requests:number;success:number;failed:number;credits:number;averageDurationMs:number}>}}|null>(null);
  const [integrationBusy, setIntegrationBusy] = useState<string | null>(null);

  const loadHistory = useServerFn(listMonitoringSearches);
  const loadBilling = useServerFn(getSocioAPIBilling);
  const testHost = useServerFn(checkSocioAPIHost);
  const removeSearch = useServerFn(deleteMonitoringSearch);
  const loadIntegrations = useServerFn(listIntegrationRegistry);
  const saveIntegrationMode = useServerFn(updateIntegrationMode);
  const loadOperations = useServerFn(getOperationalDashboard);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) { setUserId(data.session?.user.id ?? null); setAuthLoading(false); }
    }).catch(() => { if (active) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAuthLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const refreshHistory = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [latest, pageResult] = await Promise.all([
        loadHistory({ data: { page: 1, pageSize: 5 } }),
        loadHistory({ data: { page, pageSize: PAGE_SIZE, platform: platform || undefined, keyword: keyword.trim() || undefined } }),
      ]);
      setRecent(latest.items);
      setSaved(pageResult.items);
      setTotal(pageResult.total);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Aktivitas Dashboard gagal dimuat.');
    } finally { setLoading(false); }
  }, [userId, loadHistory, page, platform, keyword]);

  useEffect(() => { void refreshHistory(); }, [refreshHistory]);

  const refreshOperations = useCallback(async () => {
    if (!userId) return;
    try {
      const [registry, snapshot] = await Promise.all([loadIntegrations(), loadOperations()]);
      setIntegrations(registry.integrations as typeof integrations);
      setOperations(snapshot as typeof operations);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Registry dan metrik operasional gagal dimuat.');
    }
  }, [userId, loadIntegrations, loadOperations]);

  useEffect(() => { void refreshOperations(); }, [refreshOperations]);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setInterval(() => void refreshOperations(), 15000);
    return () => window.clearInterval(timer);
  }, [userId, refreshOperations]);

  async function changeIntegrationMode(provider: string, mode: 'on'|'off'|'paused') {
    setIntegrationBusy(provider);
    try {
      await saveIntegrationMode({ data: { provider: provider as 'socioapi'|'supabase'|'gemini'|'openai'|'decodo'|'apify', mode } });
      toast.success(`${provider.toUpperCase()} disetel ke ${mode.toUpperCase()}.`);
      await refreshOperations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kontrol integrasi gagal diperbarui.');
    } finally { setIntegrationBusy(null); }
  }

  const refreshBilling = useCallback(async () => {
    if (!userId) return;
    try {
      const result = await loadBilling();
      if (!result.ok) { setBillingError(result.message); return; }
      setBilling({
        remaining_credits: result.billing.remaining_credits,
        monthly_limit: result.billing.monthly_limit,
        current_usage: result.billing.current_usage,
        package_name: result.billing.package_name,
      });
      setBillingAt(result.synced_at);
      setBillingError('');
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : 'Billing tidak dapat dimuat.');
    }
  }, [userId, loadBilling]);

  useEffect(() => {
    if (!userId) { setBilling(null); return; }
    void refreshBilling();
    const timer = window.setInterval(() => void refreshBilling(), 60000);
    return () => window.clearInterval(timer);
  }, [userId, refreshBilling]);

  async function runConnectionCheck() {
    if (!userId || connectionLoading) return;
    setConnectionLoading(true);
    try {
      const result = await testHost();
      setConnection(result);
      if (result.reachable && result.key_configured) toast.success('Host terjangkau dan API key terdeteksi. Validitas endpoint belum diuji.');
      else toast.warning(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Uji koneksi gagal.');
    } finally { setConnectionLoading(false); }
  }

  async function deleteSaved(id: string) {
    if (!window.confirm('Hapus riwayat pencarian ini?')) return;
    try {
      await removeSearch({ data: { id } });
      toast.success('Riwayat dihapus.');
      await refreshHistory();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Riwayat gagal dihapus.');
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (authLoading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return <div className="min-h-screen bg-background text-foreground">
    <AppSidebar />
    <div className="app-main">
      <header className="topbar">
        <div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">Workspace</span><span className="text-border">/</span><strong>Usage and Connection</strong></div>
        <div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => { void refreshHistory(); void refreshBilling(); void refreshOperations(); }} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/>Refresh</Button><Button asChild variant="ghost" size="icon" aria-label="Akun SocioScope" title="Akun SocioScope"><Link to="/account"><UserRound size={18}/></Link></Button></div>
      </header>
      <main className="dashboard mx-auto w-full max-w-7xl space-y-7 px-5 py-8 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Control Center</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Usage and Connection</h1><p className="mt-2 text-sm text-muted-foreground">Ringkasan penggunaan, aktivitas, koneksi, dan kapasitas SocioScope.</p></div>
          <div className="flex gap-2"><Button size="sm" variant={activeTab === 'overview' ? 'default' : 'outline'} onClick={() => setActiveTab('overview')}>Overview</Button><Button size="sm" variant={activeTab === 'saved' ? 'default' : 'outline'} onClick={() => setActiveTab('saved')}>Saved Searches</Button></div>
        </div>

        {!userId ? <section className="rounded-xl border border-border bg-card p-8 text-center"><ShieldCheck className="mx-auto mb-3 text-muted-foreground" size={30}/><h2 className="text-lg font-semibold">Masuk untuk melihat Dashboard</h2><p className="mt-2 text-sm text-muted-foreground">Usage, aktivitas pencarian, dan koneksi akun ditampilkan setelah Anda masuk.</p><Link to="/" className="mt-4 inline-block text-sm text-primary hover:underline">Ke halaman masuk</Link></section> : activeTab === 'overview' ? <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric icon={<Coins size={18}/>} label="SocioAPI Credits" value={billing ? billing.remaining_credits.toLocaleString('id-ID',{maximumFractionDigits:2}) : 'N/A'} detail={billingError || billing?.package_name || 'Saldo provider'} />
            <Metric icon={<Activity size={18}/>} label="Requests (30 hari)" value={String(operations?.metrics.total_requests ?? 0)} detail="Request lifecycle yang tercatat" />
            <Metric icon={<CheckCircle2 size={18}/>} label="Berhasil / Gagal" value={`${operations?.metrics.successful ?? 0} / ${operations?.metrics.failed ?? 0}`} detail={`${operations?.metrics.in_progress ?? 0} masih berjalan`} />
            <Metric icon={<Database size={18}/>} label="Database / Storage" value={operations?.capacity ? formatBytes(operations.capacity.database_bytes) : 'N/A'} detail={operations?.capacity ? `Storage ${formatBytes(operations.capacity.storage_bytes)} · ${operations.capacity.storage_objects} file · batas paket tidak tersedia` : 'Metrik kapasitas belum dapat dimuat'} />
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Usage & Capacity</h2><p className="mt-1 text-xs text-muted-foreground">Snapshot saldo provider dan kapasitas layanan.</p></div><Button size="sm" variant="outline" onClick={() => void refreshBilling()} disabled={!userId}>Sync Usage</Button></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-muted/40 p-4"><p className="text-xs text-muted-foreground">Saldo SocioAPI</p><p className="mt-1 text-2xl font-bold tabular-nums">{billing ? billing.remaining_credits.toLocaleString('id-ID',{maximumFractionDigits:2}) : 'N/A'}</p><p className="mt-1 text-xs text-muted-foreground">{billing?.package_name || billingError || 'Menunggu sinkronisasi'}</p><p className="mt-2 text-[10px] text-muted-foreground">Diperbarui: {billingAt ? formatDate(billingAt) : 'Belum tersedia'}</p></div>
                <div className="rounded-lg bg-muted/40 p-4"><p className="text-xs text-muted-foreground">Kuota bulanan</p><p className="mt-1 text-2xl font-bold tabular-nums">{billing ? billing.monthly_limit.toLocaleString('id-ID') : 'N/A'}</p><p className="mt-1 text-xs text-muted-foreground">Usage provider: {billing ? billing.current_usage.toLocaleString('id-ID') : 'Belum tersedia'}</p><p className="mt-2 text-[10px] text-muted-foreground">{operations?.capacity ? `Database ${formatBytes(operations.capacity.database_bytes)} · Storage ${formatBytes(operations.capacity.storage_bytes)}` : 'Database dan storage belum dapat diukur.'} Batas kuota paket tidak tersedia dari sumber ini.</p></div>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Connection Status</h2><p className="mt-1 text-xs text-muted-foreground">SocioAPI host dan konfigurasi server.</p></div><Wifi size={18} className="text-muted-foreground"/></div>
              <div className="mt-4 space-y-3 text-sm">
                <StatusRow label="Host reachable" value={connection ? (connection.reachable ? 'Reachable' : 'Unreachable') : 'Belum diuji'} good={connection?.reachable}/>
                <StatusRow label="API key configured" value={connection ? (connection.key_configured ? 'Configured' : 'Missing') : 'Belum diuji'} good={connection?.key_configured}/>
                <StatusRow label="HTTP host status" value={connection?.host_status ? 'HTTP ' + connection.host_status : 'Belum tersedia'}/>
                <StatusRow label="Outbound IP" value={connection?.outbound_ip || 'Belum tersedia'}/>
              </div>
              {connection && <p className="mt-3 text-xs text-muted-foreground">{connection.message}</p>}
              <Button className="mt-4 w-full" variant="outline" size="sm" onClick={() => void runConnectionCheck()} disabled={connectionLoading}><Activity size={14}/>{connectionLoading ? 'Memeriksa…' : 'Test Connection'}</Button>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Recently Run</h2><p className="mt-1 text-xs text-muted-foreground">Aktivitas terakhir beserta platform, query, hasil, kredit, dan status.</p></div><Button size="sm" variant="outline" onClick={() => setActiveTab('saved')}>Lihat semua aktivitas <ExternalLink size={13}/></Button></div>
            <ActivityTable items={recent} onDelete={deleteSaved} compact />
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Active Requests</h2><p className="mt-1 text-xs text-muted-foreground">Request yang masih berjalan akan muncul setelah lifecycle job tercatat.</p></div><Zap size={18} className="text-muted-foreground"/></div>
            {operations?.active.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-2">Provider</th><th className="px-3 py-2">Operasi</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Dimulai</th></tr></thead><tbody className="divide-y divide-border">{operations.active.map(item => <tr key={item.id}><td className="px-3 py-3 font-semibold uppercase">{item.provider}</td><td className="px-3 py-3">{item.operation}</td><td className="px-3 py-3">{item.status}</td><td className="px-3 py-3">{formatDate(item.started_at)}</td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-lg border border-dashed border-border p-5 text-center"><p className="text-sm font-medium">Tidak ada request aktif</p><p className="mt-1 text-xs text-muted-foreground">Request baru dari jalur SocioAPI akan tercatat sejak dimulai sampai selesai.</p></div>}
          </section>
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Request Lifecycle</h2><p className="mt-1 text-xs text-muted-foreground">Audit request provider terbaru, durasi, HTTP status, kredit dan hasil. Rentang metrik agregat: 30 hari.</p></div><Button size="sm" variant="outline" onClick={() => void refreshOperations()}>Refresh Activity</Button></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Credits tercatat</p><p className="mt-1 text-xl font-bold tabular-nums">{(operations?.metrics.credits_used ?? 0).toLocaleString('id-ID',{maximumFractionDigits:3})}</p></div>
              <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Input tokens AI</p><p className="mt-1 text-xl font-bold tabular-nums">{(operations?.metrics.input_tokens ?? 0).toLocaleString('id-ID')}</p></div>
              <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Output tokens AI</p><p className="mt-1 text-xl font-bold tabular-nums">{(operations?.metrics.output_tokens ?? 0).toLocaleString('id-ID')}</p></div>
            </div>
            {operations?.activity.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-2">Waktu mulai</th><th className="px-3 py-2">Provider</th><th className="px-3 py-2">Operasi</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Durasi</th><th className="px-3 py-2 text-right">HTTP</th><th className="px-3 py-2 text-right">Kredit</th><th className="px-3 py-2 text-right">Hasil</th></tr></thead><tbody className="divide-y divide-border">{operations.activity.map(item => <tr key={item.id}><td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatDate(item.started_at)}</td><td className="px-3 py-3 font-semibold uppercase">{item.provider}</td><td className="px-3 py-3">{item.operation}</td><td className="px-3 py-3">{item.status}</td><td className="px-3 py-3 text-right tabular-nums">{item.duration_ms == null ? '—' : item.duration_ms.toLocaleString('id-ID') + ' ms'}</td><td className="px-3 py-3 text-right tabular-nums">{item.http_status ?? '—'}</td><td className="px-3 py-3 text-right tabular-nums">{item.credits_used ?? '—'}</td><td className="px-3 py-3 text-right tabular-nums">{item.result_count ?? '—'}</td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Belum ada lifecycle request yang tercatat.</div>}
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Integration Control</h2><p className="mt-1 text-xs text-muted-foreground">Inventaris awal layanan eksternal dan kesiapan monitoring.</p></div><Globe2 size={18} className="text-muted-foreground"/></div>
            <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-2">Provider</th><th className="px-3 py-2">Digunakan untuk</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Usage</th><th className="px-3 py-2">Control</th></tr></thead><tbody className="divide-y divide-border">
              {['socioapi','supabase','gemini','openai','decodo','apify'].map(provider => {
                const mode = integrations.find(item => item.provider === provider)?.mode ?? 'on';
                const usage = operations?.metrics.by_provider[provider];
                const health = provider === 'socioapi' && connection?.reachable ? 'Host reachable' : provider === 'supabase' ? 'Database terhubung' : 'Health check belum dijalankan';
                return <tr key={provider}>
                  <td className="px-3 py-3 font-semibold uppercase">{provider}</td>
                  <td className="px-3 py-3 text-muted-foreground">{integrationPurpose[provider]}</td>
                  <td className="px-3 py-3"><span className={mode === 'on' ? 'text-emerald-600' : mode === 'paused' ? 'text-amber-600' : 'text-destructive'}>{mode.toUpperCase()}</span><div className="text-[10px] text-muted-foreground">{health}</div></td>
                  <td className="px-3 py-3 text-muted-foreground">{usage ? `${usage.requests} req · ${usage.credits.toFixed(2)} credits` : provider === 'socioapi' && billing ? `${billing.remaining_credits.toLocaleString('id-ID')} credits tersisa` : 'Belum ada metrik provider'}</td>
                  <td className="px-3 py-3"><select aria-label={`Mode ${provider}`} value={mode} disabled={provider === 'supabase' || integrationBusy === provider} onChange={event => void changeIntegrationMode(provider, event.target.value as 'on'|'off'|'paused')} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="on">ON</option><option value="paused">PAUSE</option><option value="off">OFF</option></select></td>
                </tr>;
              })}
            </tbody></table></div>
            <p className="mt-3 text-xs text-muted-foreground">Kontrol mode tersimpan per akun dan memblokir request baru pada jalur yang sudah terhubung ke registry. Supabase dikunci ON karena merupakan infrastruktur inti. Request yang sudah berjalan tidak dibatalkan saat mode diubah.</p>
          </section>
          <section className="rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-2"><CircleAlert size={17} className="text-muted-foreground"/><h2 className="font-semibold">System Health & Alerts</h2></div><p className="mt-2 text-sm text-muted-foreground">Dashboard saat ini menampilkan hasil pemeriksaan koneksi SocioAPI yang dijalankan manual. Pemeriksaan berkala, notifikasi kuota, dan agregasi error lintas provider memerlukan health-check scheduler serta registry terpusat.</p></section>
        </> : <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Saved Searches</h2><p className="mt-1 text-xs text-muted-foreground">Riwayat pencarian tersimpan. Membuka detail tidak mengirim request baru.</p></div><Button size="sm" variant="outline" onClick={() => void refreshHistory()} disabled={loading}><RefreshCw size={13} className={loading ? 'animate-spin' : ''}/>Refresh</Button></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-xs text-muted-foreground">Platform<select value={platform} onChange={e => { setPlatform(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"><option value="">Semua platform</option>{platforms.map(item => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label><label className="grid gap-1 text-xs text-muted-foreground">Keyword<input value={keyword} onChange={e => { setKeyword(e.target.value); setPage(1); }} placeholder="Cari keyword / username" className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"/></label></div>
          <div className="mt-4"><ActivityTable items={saved} onDelete={deleteSaved}/></div>
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground"><span>{total.toLocaleString('id-ID')} riwayat · Halaman {page} dari {pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(v => Math.max(1,v-1))}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => setPage(v => Math.min(pages,v+1))}>Berikutnya</Button></div></div>
        </section>}
      </main>
    </div>
  </div>;
}

function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}) {
  return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between text-muted-foreground"><span className="text-xs">{label}</span>{icon}</div><p className="mt-3 text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 truncate text-xs text-muted-foreground" title={detail}>{detail}</p></div>;
}
function StatusRow({label,value,good}:{label:string;value:string;good?:boolean}) {
  return <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{label}</span><span className="font-medium">{good === undefined ? value : <span className={good ? 'text-emerald-600' : 'text-destructive'}>{value}</span>}</span></div>;
}
function ActivityTable({items,onDelete,compact=false}:{items:SavedInstagramSearch[];onDelete:(id:string)=>void;compact?:boolean}) {
  if (!items.length) return <div className="mt-4 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Belum ada aktivitas tersimpan.</div>;
  return <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-3">Waktu</th><th className="px-3 py-3">Aktivitas</th><th className="px-3 py-3">Platform</th><th className="px-3 py-3">Informasi</th><th className="px-3 py-3 text-right">Hasil</th><th className="px-3 py-3 text-right">Kredit</th><th className="px-3 py-3">Status</th>{!compact && <th className="px-3 py-3">Aksi</th>}</tr></thead><tbody className="divide-y divide-border">{items.map(item => {const failed=statusLabel(item)==='Failed';return <tr key={item.id} className="hover:bg-muted/30"><td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatDate(item.created_at)}</td><td className="px-3 py-3">{actionLabel(item.action)}</td><td className="px-3 py-3 font-semibold uppercase">{item.platform}</td><td className="max-w-[240px] truncate px-3 py-3" title={queryLabel(item)}>{queryLabel(item)}</td><td className="px-3 py-3 text-right tabular-nums">{item.result_count}</td><td className="px-3 py-3 text-right tabular-nums">{item.credits_used ?? '—'}</td><td className="px-3 py-3"><span className={failed?'text-destructive':'text-emerald-600'}>{failed?'Failed':'Success'} · {item.http_status}</span></td>{!compact && <td className="px-3 py-3"><div className="flex gap-2"><Link to="/" search={{savedSearch:item.id} as never} className="text-primary hover:underline">Detail</Link><button className="text-destructive hover:underline" onClick={()=>onDelete(item.id)}>Hapus</button></div></td>}</tr>})}</tbody></table></div>;
}
