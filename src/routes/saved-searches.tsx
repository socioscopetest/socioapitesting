import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowLeft, Bookmark, Database, Loader2, RefreshCw, Search, Clock3, Coins, Trash2, ChevronLeft, ChevronRight, CircleCheck, CircleAlert, Zap, Globe2, Layers, FileText, UserRound, Radio, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listMonitoringSearches, deleteMonitoringSearch } from '@/features/monitoring/history.functions';
import { getSocioAPIBilling } from '@/features/monitoring/search.functions';
import { asRecord, display, dateWIB, type SavedInstagramSearch, type Platform, type Action } from '@/features/monitoring/data';
import { supabase } from '@/integrations/supabase/client';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { lovable } from '@/integrations/lovable';
import { toast } from 'sonner';

export const Route = createFileRoute('/saved-searches')({
  head: () => ({ meta: [
    { title: 'Saved Searches — SocioScope' },
    { name: 'description', content: 'Buka kembali riwayat pencarian monitoring pribadi di SocioScope tanpa permintaan SocioAPI baru.' },
    { property: 'og:title', content: 'Saved Searches — SocioScope' },
    { property: 'og:description', content: 'Riwayat pencarian monitoring pribadi lintas platform di SocioScope.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: SavedSearchesPage,
});
const PAGE_SIZE = 20;

function queryLabel(saved: SavedInstagramSearch) {
  try {
    const params = asRecord(JSON.parse(saved.params_json));
    return display(params['keyword'] ?? params['username'] ?? params['name'] ?? params['url'] ?? params['source_name']);
  } catch { return 'Pencarian'; }
}

function SavedSearchesPage() {
  const [user, setUser] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [items, setItems] = useState<SavedInstagramSearch[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [platform, setPlatform] = useState('');
  const [action, setAction] = useState('');
  const [keyword, setKeyword] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [credits, setCredits] = useState<number | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState('');
  const fetchBilling = useServerFn(getSocioAPIBilling);
  const load = useServerFn(listMonitoringSearches);
  const remove = useServerFn(deleteMonitoringSearch);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user.id ?? null);
      setAuthLoading(false);
    }).catch(() => { if (active) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user.id ?? null);
      setAuthLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user) { setCredits(null); setBillingError(''); return; }
    let active = true;
    const sync = async () => {
      setBillingLoading(true);
      try {
        const response = await fetchBilling();
        if (!active) return;
        if (response.ok) { setCredits(response.billing.remaining_credits); setBillingError(''); }
        else setBillingError(response.message);
      } catch (error) {
        if (active) setBillingError(error instanceof Error ? error.message : 'Saldo SocioAPI tidak dapat dimuat.');
      } finally { if (active) setBillingLoading(false); }
    };
    void sync();
    const timer = window.setInterval(() => void sync(), 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user, fetchBilling]);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const result = await load({ data: { page, pageSize: PAGE_SIZE, platform: platform || undefined, action: action ? action as Action : undefined, keyword: keyword.trim() || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined } });
      setItems(result.items);
      setTotal(result.total);
    } catch (error) {
      console.error('Unable to load saved monitoring searches:', error);
      toast.error('Riwayat pencarian belum dapat dimuat. Silakan coba lagi.');
    } finally { setLoading(false); }
  }, [user, load, page, platform, action, keyword, dateFrom, dateTo]);

  useEffect(() => { if (user) void refresh(); else { setItems([]); setTotal(0); } }, [user, refresh]);

  async function signIn() {
    const response = await lovable.auth.signInWithOAuth('lovable', { redirect_uri: window.location.origin });
    if (response.error) toast.error('Tidak dapat masuk. Silakan coba kembali.');
    else if (!response.redirected) setAuthOpen(false);
  }

  async function deleteItem(id: string) {
    if (!window.confirm('Hapus riwayat pencarian ini? Tindakan ini tidak dapat dibatalkan.')) return;
    try {
      await remove({ data: { id } });
      toast.success('Riwayat berhasil dihapus.');
      if (items.length === 1 && page > 1) setPage(value => value - 1);
      else await refresh();
    } catch (error) {
      console.error('Unable to delete saved search:', error);
      toast.error(error instanceof Error ? error.message : 'Riwayat tidak dapat dihapus.');
    }
  }

  function resetFilters() {
    setPlatform(''); setAction(''); setKeyword(''); setDateFrom(''); setDateTo(''); setPage(1);
  }

  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary" /></div>;
  if (!user) return <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center"><Activity className="mb-4 text-primary" size={32} /><h1 className="text-2xl font-bold">Saved monitoring searches</h1><p className="mt-2 max-w-md text-sm text-muted-foreground">Masuk untuk melihat riwayat pencarian yang tersimpan pada akun Anda.</p><Button className="mt-5" onClick={() => setAuthOpen(true)}>Masuk</Button><Link to="/" className="mt-4 text-sm text-primary">Kembali ke dashboard</Link><AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={user} onLovableSignIn={signIn} /></div>;

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <div className="min-h-screen">
    <aside className="app-rail" aria-label="Navigasi dashboard">
      <div className="sidebar-brand-row"><Link to="/" className="brand-symbol" aria-label="SocioScope"><Activity size={22} strokeWidth={2.5} /></Link><div className="credit-badge sidebar-credit-badge" title={billingError || 'Saldo SocioAPI · sinkronisasi otomatis setiap 60 detik'}><Coins size={14} /><strong className="font-mono">{credits === null ? (billingLoading ? '…' : 'N/A') : credits.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></div></div>
      <nav className="sidebar-primary-nav" aria-label="Menu utama">
        <Link to="/" className="sidebar-nav-item"><Activity size={16}/><span>Dashboard</span></Link>
        <Link to="/saved-searches" aria-current="page" className="sidebar-nav-item sidebar-nav-active"><Bookmark size={16}/><span>Saved searches</span></Link>
        <Link to="/custom-tools" className="sidebar-nav-item"><Wrench size={16}/><span>Custom Tools</span></Link>
      </nav>
      <div className="sidebar-platforms">
        <div className="sidebar-section-heading"><Globe2 size={13}/><span>PLATFORM COVERAGE</span></div>
        <div className="sidebar-source-count">9 supported sources</div>
        {[
          ['TikTok','♪'],['Instagram','◎'],['Facebook','f'],['YouTube','▶'],['Threads','@'],['X / Twitter','@'],['News','▤'],['TV Broadcast','◉'],['Radio Broadcast','◉']
        ].map(([label,mark]) => <Link key={label} to="/" className="sidebar-platform-item"><span className="w-4 text-center text-muted-foreground">{mark}</span><span>{label}</span><span className="sidebar-supported">●</span></Link>)}
        <div className="sidebar-section-heading sidebar-core-heading"><Layers size={13}/><span>SOCIOAPI CORE</span></div>
        <Link to="/" className="sidebar-platform-item"><FileText size={16}/><span>Post Omnichannel</span></Link>
        <Link to="/" className="sidebar-platform-item"><UserRound size={16}/><span>Profile Omnichannel</span></Link>
        <Link to="/" className="sidebar-platform-item"><Radio size={16}/><span>TV/Radio Broadcast</span></Link>
        <Link to="/" className="sidebar-platform-item"><Activity size={16}/><span>Check Status Request Data</span></Link>
      </div>
      <div className="sidebar-bottom"><Link to="/" className="sidebar-nav-item"><ArrowLeft size={16}/><span>Kembali ke Dashboard</span></Link></div>
    </aside>
    <div className="app-main">
      <header className="topbar"><div className="flex items-center gap-2 text-[11px]"><span className="text-muted-foreground">Workspace</span><span className="text-border">/</span><span className="font-semibold">Saved searches</span></div><Link to="/" className="text-xs text-muted-foreground hover:text-foreground">Dashboard →</Link></header>
      <main className="dashboard mx-auto w-full max-w-6xl px-5 py-9 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Workspace / Library</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Saved monitoring searches</h1><p className="mt-2 text-sm text-muted-foreground">Riwayat sukses dan kegagalan API. Membuka hasil tersimpan tidak mengirim request baru ke SocioAPI.</p></div><div className="flex items-center gap-3"><span className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">{total.toLocaleString('id-ID')} riwayat</span><Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</Button></div></div>

      <section aria-label="Filter riwayat pencarian" className="mt-7 rounded-xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Search size={16} />Filter riwayat</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="grid gap-1 text-xs text-muted-foreground">Platform<select value={platform} onChange={e => { setPlatform(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"><option value="">Semua platform</option>{(['instagram','tiktok','twitter','facebook','youtube','threads','news','tv','radio','core'] as Platform[]).map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}</select></label>
          <label className="grid gap-1 text-xs text-muted-foreground">Jenis pencarian<select value={action} onChange={e => { setAction(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"><option value="">Semua jenis</option><option value="search_post">Search Post</option><option value="search_profile">Search Profile</option><option value="request_post">Request Search Post</option><option value="request_reply">Request Search Reply</option><option value="request_profile">Request Search Profile</option></select></label>
          <label className="grid gap-1 text-xs text-muted-foreground lg:col-span-1">Keyword<input value={keyword} onChange={e => { setKeyword(e.target.value); setPage(1); }} placeholder="Cari keyword / username" className="h-9 min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground" /></label>
          <label className="grid gap-1 text-xs text-muted-foreground">Dari tanggal<input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
          <label className="grid gap-1 text-xs text-muted-foreground">Sampai tanggal<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e => { setDateTo(e.target.value); setPage(1); }} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        </div>
        <div className="mt-3 flex justify-end"><Button variant="ghost" size="sm" onClick={resetFilters}>Reset filter</Button></div>
      </section>

      {loading && items.length === 0 ? <div role="status" className="flex justify-center py-24 text-sm text-muted-foreground"><Loader2 className="mr-2 animate-spin" />Memuat riwayat tersimpan…</div> : items.length ? <>
        <div className="mt-5 grid gap-3 md:grid-cols-2">{items.map(saved => {
          const failed = saved.sync_status === 'failed' || saved.http_status >= 400;
          return <article key={saved.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><Database size={16} className="shrink-0 text-primary" /><span className="text-[11px] font-bold uppercase tracking-wide">{saved.platform}</span><span className="rounded bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">{saved.action === 'search_post' ? 'Search Post' : saved.action === 'search_profile' ? 'Search Profile' : saved.action === 'request_post' ? 'Request Search Post' : saved.action === 'request_reply' ? 'Request Search Reply' : 'Request Search Profile'}</span></div><span className={failed ? 'inline-flex shrink-0 items-center gap-1 rounded-full bg-destructive/10 px-2 py-1 text-[10px] font-semibold text-destructive' : 'inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-1 text-[10px] font-semibold text-primary'}>{failed ? <CircleAlert size={12} /> : <CircleCheck size={12} />}{failed ? 'Failed' : 'Synced'} · HTTP {saved.http_status}</span></div>
            <h2 className="mt-4 truncate text-base font-bold">{queryLabel(saved)}</h2>
            {failed && <p className="mt-2 rounded-md bg-destructive/5 px-3 py-2 text-xs text-destructive">{saved.error_message || `Request gagal dengan HTTP ${saved.http_status}`}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1"><Clock3 size={12} />{dateWIB(saved.created_at)}</span><span>{saved.result_count} hasil</span><span className="inline-flex items-center gap-1"><Coins size={12} />{saved.credits_used === null ? 'Tidak tersedia' : `${saved.credits_used} kredit`}</span></div>
            <div className="mt-3 text-[10px] text-muted-foreground">Diperbarui: {dateWIB(saved.updated_at || saved.synced_at || saved.created_at)}</div>
            <div className="mt-4 flex items-center justify-between gap-2"><a href={`/?savedSearch=${encodeURIComponent(saved.id)}`} className="text-xs font-semibold text-primary hover:underline">{failed ? 'Lihat catatan error' : 'Buka hasil tersimpan'} →</a><Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => void deleteItem(saved.id)} aria-label="Hapus riwayat"><Trash2 size={14} />Hapus</Button></div>
          </article>;
        })}</div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="text-xs text-muted-foreground">Halaman {page} dari {pages} · Menampilkan {items.length} dari {total.toLocaleString('id-ID')} riwayat</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}><ChevronLeft size={14} />Sebelumnya</Button><Button variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => setPage(p => p + 1)}>Berikutnya<ChevronRight size={14} /></Button></div></div>
      </> : <div className="mt-10 rounded-xl border border-dashed border-border px-6 py-16 text-center"><Database className="mx-auto mb-4 text-muted-foreground" size={28} /><h2 className="text-base font-bold">Tidak ada riwayat yang cocok</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Ubah filter atau mulai pencarian baru. Respons sukses maupun kegagalan HTTP akan dicatat di sini.</p><Button variant="outline" className="mt-5" onClick={resetFilters}>Reset filter</Button></div>}
      </main>
    </div>
  </div>;
}
