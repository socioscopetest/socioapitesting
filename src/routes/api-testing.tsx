import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Activity, ShieldAlert, CheckCircle2, XCircle, Database, Globe, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppSidebar } from '@/components/app-sidebar';
import { runLocalTestSuite, runHttpNegativeSuite, runPositiveContractSuite, type LocalTestResult } from '@/features/monitoring/testing';
import { officialEndpointCatalog, officialCatalogStatusCounts, type OfficialEndpointCatalogItem, type OfficialCatalogStatus } from '@/features/monitoring/catalog';
import { searchSocioAPI, getSocioAPIBilling, verifyMonitoringSearchPersistence } from '@/features/monitoring/search.functions';
import type { Platform } from '@/features/monitoring/data';

export const Route = createFileRoute('/api-testing')({
  head: () => ({ meta: [{ title: 'SocioAPI Testing Lab — SocioScope' }, { name: 'description', content: 'Endpoint coverage and positive/negative tests for SocioAPI.' }, { property: 'og:title', content: 'SocioAPI Testing Lab — SocioScope' }, { property: 'og:description', content: 'Endpoint coverage and positive/negative tests for SocioAPI.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: ApiTestingPage,
});

function ApiTestingPage() {
  const [sidebarCredits,setSidebarCredits] = useState<number | null>(null);
  useEffect(() => { let active = true; void getSocioAPIBilling().then(response => { if (active && response.ok) setSidebarCredits(response.billing['remaining_credits']); }).catch(() => undefined); return () => { active = false; }; }, []);
  const [results,setResults] = useState<LocalTestResult[]>([]);
  const [ran,setRan] = useState(false);
  const [livePlatform,setLivePlatform] = useState<Platform>('instagram');
  const [liveKeyword,setLiveKeyword] = useState('socioapi testing');
  const [liveBusy,setLiveBusy] = useState(false);
  const [liveReport,setLiveReport] = useState<{httpStatus:number;resultCount:number;reportedCredits:number|null;billingDelta:number|null;checks:Array<{label:string;passed:boolean;detail:string}>;message:string}|null>(null);
  const localNegativeCount = runLocalTestSuite().length;
  const httpNegativeCount = runHttpNegativeSuite().length;
  const negativeSuiteCount = localNegativeCount + httpNegativeCount;
  const allLocalCount = negativeSuiteCount + runPositiveContractSuite().length;
  const negativeCount = results.filter(item => item.category === 'negative').length;
  const passed = results.filter(item => item.passed).length;
  const grouped = useMemo(() => {
    const groups = new Map<string, OfficialEndpointCatalogItem[]>();
    for (const endpoint of officialEndpointCatalog) groups.set(endpoint.module,[...(groups.get(endpoint.module) ?? []),endpoint]);
    return [...groups.entries()];
  },[]);
  function runNegative() { setResults([...runLocalTestSuite(), ...runHttpNegativeSuite()]); setRan(true); }
  function runAllLocal() { setResults([...runPositiveContractSuite(), ...runLocalTestSuite(), ...runHttpNegativeSuite()]); setRan(true); }
  async function runLiveProbe() {
    if (!liveKeyword.trim() || liveBusy) return;
    setLiveBusy(true); setLiveReport(null);
    try {
      const before = await getSocioAPIBilling();
      const response = await searchSocioAPI({ data: { platform: livePlatform, action: 'search_post', params: { keyword: liveKeyword.trim(), event_type: 'post', page: '1' } } });
      let payload: Record<string, unknown> = {};
      try { const parsed: unknown = JSON.parse(response.payloadJSON); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>; } catch { /* invalid response remains a failed contract */ }
      const data = Array.isArray(payload['data']) ? payload['data'] : [];
      const billing = payload['billing'] && typeof payload['billing'] === 'object' && !Array.isArray(payload['billing']) ? payload['billing'] as Record<string, unknown> : {};
      const charge = billing['credit_used'] ?? billing['credits_used'];
      const reportedCredits = typeof charge === 'number' && Number.isFinite(charge) ? charge : null;
      const saved = response.synced_search_id ? await verifyMonitoringSearchPersistence({ data: { id: response.synced_search_id } }) : { ok: false as const, found: false, message: 'Server tidak mengembalikan ID record tersimpan.' };
      const after = await getSocioAPIBilling();
      const billingDelta = before.ok && after.ok ? Number((before.billing['remaining_credits'] - after.billing['remaining_credits']).toFixed(4)) : null;
      const apiOk = response.http_status >= 200 && response.http_status < 300 && payload['status'] !== 'error' && (typeof payload['status_code'] !== 'number' || payload['status_code'] < 400);
      setLiveReport({ httpStatus: response.http_status, resultCount: data.length, reportedCredits, billingDelta, message: typeof payload['message'] === 'string' ? payload['message'] : 'Probe selesai.', checks: [
        { label: 'HTTP response', passed: response.http_status >= 200 && response.http_status < 300, detail: 'HTTP ' + response.http_status },
        { label: 'SocioAPI application status', passed: apiOk, detail: String(payload['status'] ?? payload['status_code'] ?? 'Status tidak tersedia') },
        { label: 'Response data shape', passed: Array.isArray(payload['data']), detail: Array.isArray(payload['data']) ? data.length + ' item pada data[]; data kosong tidak otomatis gagal.' : 'Field data[] tidak ditemukan.' },
        { label: 'Supabase persistence readback', passed: saved.ok && saved.found, detail: saved.found ? 'Record berhasil dibaca ulang untuk pengguna yang sama.' : saved.message },
        { label: 'Explicit credit usage', passed: reportedCredits !== null, detail: reportedCredits === null ? 'SocioAPI tidak melaporkan credit_used secara eksplisit.' : reportedCredits + ' kredit dilaporkan oleh response.' },
        { label: 'Billing balance snapshot', passed: billingDelta !== null, detail: billingDelta === null ? 'Saldo sebelum/sesudah tidak lengkap.' : 'Perubahan saldo teramati: ' + billingDelta + ' kredit; dapat mencakup aktivitas lain yang berjalan bersamaan.' },
      ] });
    } catch (error) {
      setLiveReport({ httpStatus: 0, resultCount: 0, reportedCredits: null, billingDelta: null, message: error instanceof Error ? error.message : 'Live probe gagal.', checks: [{ label: 'Live integration probe', passed: false, detail: error instanceof Error ? error.message : 'Unknown error' }] });
    } finally { setLiveBusy(false); }
  }
  return <main className="min-h-screen bg-background text-foreground">
    <div className="min-h-screen lg:flex">
      <AppSidebar credits={sidebarCredits} />

      <div className="app-main min-w-0 flex-1">
    <div id="overview" className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Kembali ke Dashboard</Link><h1 className="mt-3 text-3xl font-bold tracking-tight">SocioAPI Testing Lab</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Pusat pengujian menyeluruh SocioAPI: katalog endpoint, kontrak request/response, kualitas data, pagination, billing, database, reliabilitas, dan integrasi frontend. Simulasi lokal tidak mengonsumsi kredit.</p></div>
        <div className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">Katalog resmi: {officialEndpointCatalog.length} endpoint · 11 modul</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric icon={<Globe className="h-5 w-5"/>} label="Endpoint resmi" value={String(officialEndpointCatalog.length)} detail="61 endpoint dalam 11 modul SocioAPI"/>
        <Metric icon={<ShieldAlert className="h-5 w-5"/>} label="Tes negatif lokal" value={String(negativeSuiteCount)} detail={`${localNegativeCount} validasi input + ${httpNegativeCount} simulasi HTTP`}/>
        <Metric icon={<Database className="h-5 w-5"/>} label="Kontrak persistensi" value="Disimulasikan" detail="Tes DB live masih tahap integrasi"/>
        <Metric icon={<Activity className="h-5 w-5"/>} label="Detail dokumentasi" value="58 / 61" detail="3 endpoint Intelligence menunggu konfirmasi"/>
      </div>
      <section id="testing-areas" className="space-y-4">
        <div><h2 className="text-lg font-semibold">Area Pengujian</h2><p className="text-sm text-muted-foreground">Satu tempat untuk memeriksa seluruh siklus integrasi. Status menunjukkan kemampuan yang benar-benar tersedia saat ini, bukan asumsi bahwa semua endpoint dokumentasi sudah terintegrasi.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {title:'Endpoint Coverage',detail:'Inventaris route aplikasi dan pencocokan dengan dokumentasi resmi SocioAPI.',status:'Registry aplikasi tersedia',tone:'text-amber-700'},
            {title:'Request & Response Inspector',detail:'Pemeriksaan HTTP status, JSON, application status, struktur data, dan pesan error.',status:'Validator lokal tersedia',tone:'text-emerald-700'},
            {title:'Data Quality Validator',detail:'Validasi bentuk data, field penting, data kosong, dan konsistensi platform.',status:'Validasi kontrak dasar',tone:'text-amber-700'},
            {title:'Database Persistence',detail:'Memastikan request dan response tersimpan serta dapat dibaca kembali dari Supabase.',status:'Live verification belum tersedia',tone:'text-amber-700'},
            {title:'Pagination & Collection',detail:'Pemeriksaan page, cursor, sort, rentang tanggal, duplikasi, dan kelengkapan hasil.',status:'Perlu runner integrasi',tone:'text-amber-700'},
            {title:'Credit & Billing Monitor',detail:'Membandingkan saldo sebelum/sesudah dan biaya aktual yang dilaporkan API.',status:'Perlu pengujian live terkontrol',tone:'text-amber-700'},
            {title:'Negative & Reliability Tests',detail:'Validasi input, HTTP error, malformed JSON, timeout, rate limit, dan kegagalan simpan.',status:'Simulasi lokal tersedia',tone:'text-emerald-700'},
            {title:'End-to-End Frontend',detail:'Melacak alur SocioAPI → backend → Supabase → tampilan hasil.',status:'Perlu verifikasi live',tone:'text-amber-700'},
          ].map(area=><article key={area.title} className="rounded-xl border bg-card p-4"><h3 className="text-sm font-semibold">{area.title}</h3><p className="mt-2 min-h-10 text-xs leading-5 text-muted-foreground">{area.detail}</p><p className={`mt-3 text-[11px] font-medium ${area.tone}`}>{area.status}</p></article>)}
        </div>
      </section>
      <section id="local-tests" className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-semibold"><FlaskConical className="h-5 w-5"/>Positive & Negative Testing — tanpa kredit API</h2><p className="mt-1 text-sm text-muted-foreground">Tes lokal mencakup validasi input, simulasi HTTP 400/401/403/404/429/500, JSON rusak, data kosong, billing hilang, dan kegagalan persistensi.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={runNegative}>Jalankan {negativeSuiteCount} tes negatif</Button><Button onClick={runAllLocal}>Jalankan semua {allLocalCount} tes lokal</Button></div></div>
        {ran && <div className="mt-4 space-y-3"><div className="flex flex-wrap gap-4 text-sm"><span className="font-medium">{passed}/{results.length} lulus</span><span className="text-emerald-600">{results.filter(r=>r.passed).length} passed</span><span className="text-destructive">{results.filter(r=>!r.passed).length} failed</span></div>{results.map(result=><div key={result.id} className="flex items-start gap-3 rounded-lg border p-3"><span className="mt-0.5">{result.passed?<CheckCircle2 className="h-5 w-5 text-emerald-600"/>:<XCircle className="h-5 w-5 text-destructive"/>}</span><div><p className="text-sm font-medium">{result.label}</p><p className="text-xs text-muted-foreground">{result.detail}</p></div></div>)}</div>}
      </section>
      <section id="live-probe" className="rounded-xl border bg-card p-5">
        <div><h2 className="text-lg font-semibold">Live Integration Probe — 1 request berbayar</h2><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Jalankan satu Search Post sungguhan memakai kredensial server. Pemeriksaan mencakup HTTP, status aplikasi, bentuk data, readback Supabase, dan credit usage eksplisit. Tidak ada retry otomatis. Hasil kosong tetap dapat valid bila API menyatakan sukses.</p></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]">
          <select aria-label="Platform live test" className="h-10 rounded-md border bg-background px-3 text-sm" value={livePlatform} onChange={event=>setLivePlatform(event.target.value as Platform)}>{(['instagram','twitter','tiktok','facebook','youtube','threads'] as Platform[]).map(platform=><option key={platform} value={platform}>{platform.toUpperCase()}</option>)}</select>
          <input aria-label="Keyword live test" className="h-10 min-w-0 rounded-md border bg-background px-3 text-sm" value={liveKeyword} onChange={event=>setLiveKeyword(event.target.value)} maxLength={200} placeholder="Keyword pengujian"/>
          <Button onClick={runLiveProbe} disabled={liveBusy || !liveKeyword.trim()}>{liveBusy?'Menjalankan…':'Jalankan 1 Live Test'}</Button>
        </div>
        {liveReport && <div className="mt-4 space-y-3"><div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">HTTP</p><p className="text-xl font-semibold">{liveReport.httpStatus || '—'}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Hasil ditemukan</p><p className="text-xl font-semibold">{liveReport.resultCount}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Credit dilaporkan / delta saldo</p><p className="text-xl font-semibold">{liveReport.reportedCredits ?? '—'} / {liveReport.billingDelta ?? '—'}</p></div></div><p className="text-sm text-muted-foreground">{liveReport.message}</p>{liveReport.checks.map((check,index)=><div key={index} className="flex items-start gap-3 rounded-lg border p-3"><span className="mt-0.5">{check.passed?<CheckCircle2 className="h-5 w-5 text-emerald-600"/>:<XCircle className="h-5 w-5 text-destructive"/>}</span><div><p className="text-sm font-medium">{check.label}</p><p className="text-xs text-muted-foreground">{check.detail}</p></div></div>)}</div>}
      </section>
      <section id="endpoint-registry" className="space-y-4">
        <div><h2 className="text-lg font-semibold">Master Katalog Resmi SocioAPI — 61 Endpoint</h2><p className="text-sm text-muted-foreground">Setiap baris mencocokkan method, path, parameter resmi, dan route yang ditemukan di source code aplikasi. Tautan dokumentasi membuka halaman detail resmi yang berhasil ditemukan.</p>
          <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full border px-2 py-1 text-emerald-700">Match: {officialCatalogStatusCounts.Match}</span><span className="rounded-full border px-2 py-1 text-amber-700">Parameter Mismatch: {officialCatalogStatusCounts['Parameter Mismatch']}</span><span className="rounded-full border px-2 py-1 text-red-700">Belum Diimplementasikan: {officialCatalogStatusCounts['Belum Diimplementasikan']}</span><span className="rounded-full border px-2 py-1 text-violet-700">Perlu Konfirmasi: {officialCatalogStatusCounts['Perlu Konfirmasi SocioAPI']}</span></div>
        </div>
        {grouped.map(([module,items])=><div key={module} className="overflow-hidden rounded-xl border bg-card"><div className="border-b px-4 py-3 font-semibold">{module} <span className="ml-2 text-xs font-normal text-muted-foreground">{items.length} endpoint resmi</span></div><div className="divide-y">{items.map(endpoint=><article key={endpoint.id} className="space-y-2 px-4 py-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-semibold">{endpoint.name}</p><p className="font-mono text-xs text-muted-foreground">{(endpoint.method ?? 'Method belum dikonfirmasi') + ' ' + (endpoint.officialPath ?? 'Path resmi belum dipublikasikan')}</p></div><span className={'rounded-full border px-2 py-1 text-xs ' + catalogStatusClass(endpoint.status)}>{endpoint.status}</span></div><div className="grid gap-1 text-xs md:grid-cols-2"><p><span className="font-medium">Route aplikasi:</span> <code className="break-all">{endpoint.appRoute ?? 'Belum tersedia'}</code></p><p><span className="font-medium">Parameter resmi:</span> {endpoint.parameters}</p></div><p className="text-xs text-muted-foreground">{endpoint.note}</p><div>{endpoint.docsUrl?<a href={endpoint.docsUrl} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary underline underline-offset-2">Buka dokumentasi resmi</a>:<span className="text-xs text-violet-700">Halaman detail resmi belum ditemukan</span>}</div></article>)}</div></div>)}
      </section>
      <section id="reports" className="rounded-xl border border-dashed p-5"><h2 className="font-semibold">Tes integrasi API berbayar</h2><p className="mt-1 text-sm text-muted-foreground">Belum dijalankan dari halaman ini. Tes berikutnya perlu memakai kredensial server yang sudah tersimpan, merekam saldo sebelum/sesudah, dan membatasi jumlah request. Negative test HTTP (401/403/404/429) akan menggunakan lingkungan mock atau kontrak sandbox bila tersedia agar tidak membebani kredit maupun mengubah data akun.</p></section>
    </div>
      </div>
    </div>
  </main>;
}
function catalogStatusClass(status: OfficialCatalogStatus): string {
  if (status === 'Match') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'Parameter Mismatch') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (status === 'Path Mismatch') return 'border-orange-200 bg-orange-50 text-orange-800';
  if (status === 'Belum Diimplementasikan') return 'border-red-200 bg-red-50 text-red-700';
  return 'border-violet-200 bg-violet-50 text-violet-700';
}
function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}) {
 return <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground">{icon}<span className="text-xs">{label}</span></div><p className="mt-3 text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>;
}
