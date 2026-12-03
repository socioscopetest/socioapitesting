import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowLeft, Database, Loader2, RefreshCw, Search, Clock3, Coins } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listMonitoringSearches } from '@/features/monitoring/history.functions';
import { asRecord, display, dateWIB, type SavedInstagramSearch } from '@/features/monitoring/data';
import { supabase } from '@/integrations/supabase/client';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { lovable } from '@/integrations/lovable';
import { toast } from 'sonner';

export const Route = createFileRoute('/saved-searches')({ component: SavedSearchesPage });

function queryLabel(saved: SavedInstagramSearch) {
  try {
    const params = asRecord(JSON.parse(saved.params_json));
    return display(params['keyword'] ?? params['username'] ?? params['name'] ?? params['source_name']);
  } catch { return 'Pencarian'; }
}

function SavedSearchesPage() {
  const [user, setUser] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [items, setItems] = useState<SavedInstagramSearch[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useServerFn(listMonitoringSearches);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user.email ?? data.session?.user.id ?? null);
      setAuthLoading(false);
    }).catch(() => { if (active) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user.email ?? session?.user.id ?? null);
      setAuthLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try { setItems(await load()); }
    catch (error) {
      console.error('Unable to load saved monitoring searches:', error);
      toast.error('Riwayat pencarian belum dapat dimuat. Silakan coba lagi.');
    } finally { setLoading(false); }
  }, [user, load]);

  useEffect(() => { if (user) void refresh(); else setItems([]); }, [user, refresh]);

  async function signIn() {
    const response = await lovable.auth.signInWithOAuth('lovable', { redirect_uri: window.location.origin });
    if (response.error) toast.error('Tidak dapat masuk. Silakan coba kembali.');
    else if (!response.redirected) setAuthOpen(false);
  }

  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary" /></div>;
  if (!user) return <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center"><Activity className="mb-4 text-primary" size={32} /><h1 className="text-2xl font-bold">Saved monitoring searches</h1><p className="mt-2 max-w-md text-sm text-muted-foreground">Masuk untuk melihat riwayat pencarian yang tersimpan pada akun Anda.</p><Button className="mt-5" onClick={() => setAuthOpen(true)}>Masuk</Button><Link to="/" className="mt-4 text-sm text-primary">Kembali ke dashboard</Link><AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={user} onLovableSignIn={signIn} /></div>;

  return <div className="min-h-screen bg-background">
    <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background/95 px-5 py-4 backdrop-blur md:px-10">
      <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary"><Activity size={20} /></div><div><p className="text-sm font-extrabold">SocioScope</p><p className="text-[10px] text-muted-foreground">MONITORING WORKSPACE</p></div></div>
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} />Dashboard</Link>
    </header>
    <main className="mx-auto w-full max-w-5xl px-5 py-9 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Workspace / Library</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Saved monitoring searches</h1><p className="mt-2 text-sm text-muted-foreground">Buka kembali hasil pencarian tanpa mengirim request baru ke SocioAPI atau menggunakan kredit.</p></div><div className="flex items-center gap-3"><span className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">{items.length} tersimpan</span><Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</Button></div></div>
      {loading && items.length === 0 ? <div role="status" className="flex justify-center py-24 text-sm text-muted-foreground"><Loader2 className="mr-2 animate-spin" />Memuat riwayat tersimpan…</div> : items.length ? <div className="mt-8 grid gap-3 md:grid-cols-2">{items.map(saved => <a key={saved.id} href={`/?savedSearch=${encodeURIComponent(saved.id)}`} className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-accent/30"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><Database size={16} className="shrink-0 text-primary" /><span className="text-[11px] font-bold uppercase tracking-wide">{saved.platform}</span><span className="rounded bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">{saved.action === 'search_post' ? 'Search Post' : 'Search Profile'}</span></div><Search size={15} className="shrink-0 text-muted-foreground transition-colors group-hover:text-primary" /></div><h2 className="mt-4 truncate text-base font-bold">{queryLabel(saved)}</h2><div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1"><Clock3 size={12} />{dateWIB(saved.created_at)}</span><span>{saved.result_count} hasil</span><span className="inline-flex items-center gap-1"><Coins size={12} />{display(saved.credits_used)} kredit</span></div><p className="mt-4 text-xs font-semibold text-primary">Buka hasil tersimpan →</p></a>)}</div> : <div className="mt-10 rounded-xl border border-dashed border-border px-6 py-16 text-center"><Database className="mx-auto mb-4 text-muted-foreground" size={28} /><h2 className="text-base font-bold">Belum ada pencarian tersimpan</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Hasil pencarian yang berhasil akan muncul di sini dan dapat dibuka kembali tanpa memakai kredit SocioAPI.</p><Button asChild className="mt-5"><Link to="/">Mulai pencarian</Link></Button></div>}
    </main>
  </div>;
}
