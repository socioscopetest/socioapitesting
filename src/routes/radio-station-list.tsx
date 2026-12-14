import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ExternalLink, Loader2, Radio, RefreshCw, Search, Tv } from 'lucide-react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSocioAPIBilling, getSocioAPIRadioSources } from '@/features/monitoring/search.functions';
import { asRecord, getRadioSourceItems, type RadioSource } from '@/features/monitoring/data';

type SourceFilter = 'all' | 'radio' | 'tv';
type MediaFilter = 'all' | 'local' | 'international';

export const Route = createFileRoute('/radio-station-list')({
  head: () => ({ meta: [
    { title: 'Radio Station List — SocioScope' },
    { name: 'description', content: 'Daftar sumber radio dan TV dari SocioAPI.' },
  ] }),
  component: RadioStationListPage,
});

function RadioStationListPage() {
  const loadSources = useServerFn(getSocioAPIRadioSources);
  const loadBilling = useServerFn(getSocioAPIBilling);
  const [credits, setCredits] = useState<number | null>(null);
  const [sources, setSources] = useState<RadioSource[]>([]);
  const [totalSources, setTotalSources] = useState<number | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [outboundIp, setOutboundIp] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadBilling().then(result => { if (active && result.ok) setCredits(result.billing.remaining_credits); }).catch(() => undefined);
    return () => { active = false; };
  }, [loadBilling]);

  const refresh = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setMessage('');
    try {
      const response = await loadSources();
      setHttpStatus(response.http_status);
      setOutboundIp(response.outbound_ip ?? null);
      let payload: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(response.payloadJSON);
        payload = asRecord(parsed);
      } catch {
        setMessage('Respons SocioAPI tidak dapat dibaca sebagai JSON.');
        setSources([]);
        setTotalSources(null);
        return;
      }
      const apiStatus = typeof payload['status_code'] === 'number' ? payload['status_code'] : response.http_status;
      const failed = response.http_status < 200 || response.http_status >= 300 || apiStatus >= 400 || payload['status'] === 'error';
      if (failed) {
        setMessage(typeof payload['message'] === 'string' ? payload['message'] : `SocioAPI merespons HTTP ${response.http_status}.`);
        setSources([]);
        setTotalSources(null);
        return;
      }
      const nextSources = getRadioSourceItems(payload);
      setSources(nextSources);
      setTotalSources(typeof payload['total_sources'] === 'number' ? payload['total_sources'] : nextSources.length);
      setLoadedAt(new Date().toISOString());
      setMessage(typeof payload['message'] === 'string' ? payload['message'] : 'Daftar sumber berhasil diperbarui.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengambil daftar sumber dari SocioAPI.');
      setSources([]);
      setTotalSources(null);
    } finally {
      setLoading(false);
    }
  }, [loadSources, loading]);

  const filtered = useMemo(() => sources.filter(source => {
    const matchesType = sourceFilter === 'all' || source.type === sourceFilter;
    const matchesMedia = mediaFilter === 'all' || source.media === mediaFilter;
    const matchesQuery = [source.name, source.key_name, source.type, source.media].join(' ').toLowerCase().includes(query.trim().toLowerCase());
    return matchesType && matchesMedia && matchesQuery;
  }), [sources, sourceFilter, mediaFilter, query]);

  const radioCount = sources.filter(source => source.type === 'radio').length;
  const tvCount = sources.filter(source => source.type === 'tv').length;
  const localCount = sources.filter(source => source.media === 'local').length;
  const internationalCount = sources.filter(source => source.media === 'international').length;

  return <main className="min-h-screen bg-background text-foreground">
    <div className="min-h-screen lg:flex">
      <AppSidebar credits={credits}/>
      <div className="app-main min-w-0 flex-1">
        <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Radio className="h-4 w-4"/> Radio Broadcast / Sources</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight">Radio Station List</h1>
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Direktori sumber siaran radio dan TV yang tersedia pada SocioAPI. Tekan tombol untuk mengambil daftar terbaru dari server SocioAPI.</p>
            </div>
            <Button onClick={() => void refresh()} disabled={loading} className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin"/> : <RefreshCw className="h-4 w-4"/>}
              {loading ? 'Mengambil data…' : sources.length ? 'Refresh daftar sumber' : 'Ambil daftar sumber'}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric icon={<Activity className="h-5 w-5"/>} label="Total sumber" value={totalSources === null ? '—' : String(totalSources)} detail={sources.length ? `${sources.length} record valid diterima` : 'Belum ada data live'}/>
            <Metric icon={<Radio className="h-5 w-5"/>} label="Radio" value={String(radioCount)} detail="Sumber audio streaming"/>
            <Metric icon={<Tv className="h-5 w-5"/>} label="Televisi" value={String(tvCount)} detail="Sumber TV / live video"/>
            <Metric icon={<Activity className="h-5 w-5"/>} label="Lokal / Internasional" value={`${localCount} / ${internationalCount}`} detail="Berdasarkan field media"/>
          </div>

          <section className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/>
                <Input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama stasiun atau key name…" className="pl-9"/>
              </div>
              <div className="flex flex-wrap gap-2">
                <FilterButton active={sourceFilter === 'all'} onClick={() => setSourceFilter('all')}>Semua jenis</FilterButton>
                <FilterButton active={sourceFilter === 'radio'} onClick={() => setSourceFilter('radio')}>Radio</FilterButton>
                <FilterButton active={sourceFilter === 'tv'} onClick={() => setSourceFilter('tv')}>TV</FilterButton>
                <span className="mx-1 hidden border-l sm:block"/>
                <FilterButton active={mediaFilter === 'all'} onClick={() => setMediaFilter('all')}>Semua cakupan</FilterButton>
                <FilterButton active={mediaFilter === 'local'} onClick={() => setMediaFilter('local')}>Lokal</FilterButton>
                <FilterButton active={mediaFilter === 'international'} onClick={() => setMediaFilter('international')}>Internasional</FilterButton>
              </div>
            </div>
            {httpStatus !== null && <p className="mt-4 text-xs text-muted-foreground">HTTP {httpStatus}{outboundIp ? ` · Outbound IP ${outboundIp}` : ''}{loadedAt ? ` · Diperbarui ${new Date(loadedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` : ''}</p>}
            {message && <p className={`mt-3 rounded-lg border px-3 py-2 text-sm ${httpStatus !== null && httpStatus >= 400 ? 'border-destructive/40 text-destructive' : 'text-muted-foreground'}`}>{message}</p>}
          </section>

          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
              <div><h2 className="font-semibold">Daftar sumber siaran</h2><p className="text-xs text-muted-foreground">{filtered.length} dari {sources.length} sumber ditampilkan</p></div>
              <span className="text-xs text-muted-foreground">Sumber dari SocioAPI</span>
            </div>
            {loading && <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/>Memuat daftar sumber…</div>}
            {!loading && sources.length === 0 && <div className="p-10 text-center"><Radio className="mx-auto h-8 w-8 text-muted-foreground"/><p className="mt-3 text-sm font-medium">Belum ada daftar sumber</p><p className="mt-1 text-xs text-muted-foreground">Klik “Ambil daftar sumber” untuk meminta data terbaru dari SocioAPI.</p></div>}
            {!loading && sources.length > 0 && filtered.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">Tidak ada sumber yang cocok dengan filter.</p>}
            {!loading && filtered.length > 0 && <div className="divide-y">
              {filtered.map((source, index) => <article key={source.key_name + '-' + index} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium">{source.name}</h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase">{source.type}</span>
                    <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{source.media}</span>
                  </div>
                  <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{source.key_name}</p>
                </div>
                <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-2 text-xs font-medium text-primary hover:underline">
                  Buka sumber <ExternalLink className="h-3.5 w-3.5"/>
                </a>
              </article>)}
            </div>}
          </section>
        </div>
      </div>
    </div>
  </main>;
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${active ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'}`}>{children}</button>;
}

function Metric({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return <article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground">{icon}<span className="text-xs">{label}</span></div><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></article>;
}
