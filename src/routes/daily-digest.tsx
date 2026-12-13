import { createFileRoute } from '@tanstack/react-router';
import type { FormEvent, ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Activity, Circle, Square, Clock3, Database, FlaskConical, Search, ShieldCheck, XCircle, Pencil, Plus, Save, Settings2, Archive, LoaderCircle, CheckSquare2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppSidebar } from '@/components/app-sidebar';
import { digestCategories, type DigestQuery } from '@/features/digest/query-registry';
import { parseDigestPublishedDate } from '@/features/digest/date-window';
import { getSocioAPIBilling, searchSocioAPI, saveDigestQueryValidation, listDigestQueryValidations, updateDigestQueryValidationDecision, listDigestQueries, createDigestQuery, updateDigestQuery, setDigestQueryActive, listDigestQueryExecutionStatuses, updateDigestQueryExecutionStatus } from '@/features/monitoring/search.functions';
import { importSocioApiSearchToDigestPool } from '@/features/digest/digest-builder.functions';

type ValidationRow = {
  id: string; query_id: string; category: string; subtopic: string; query_expression: string;
  window_start: string; window_end: string; http_status: number | null; api_status: string | null;
  result_count: number; credits_reported: number | null; billing_before: number | null;
  billing_after: number | null; billing_delta: number | null; sample_articles: Array<Record<string, unknown>>;
  relevance_decision: 'pending' | 'relevant' | 'needs_revision' | 'irrelevant';
  relevance_notes: string | null; activation_status: 'disabled' | 'approved'; created_at: string;
};

type ManagedDigestQuery = DigestQuery & { sort_order: number; is_active: boolean };
type ExecutionStatus = { query_id: string; category: string; subtopic: string; status: 'processing' | 'completed' | 'failed'; latest_validation_id: string | null; last_error: string | null; started_at: string | null; finished_at: string | null; updated_at: string };

const jakartaDate = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const numeric = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
const publishedDate = (article: Record<string, unknown>): Date | null => parseDigestPublishedDate(article['published_at']) ?? parseDigestPublishedDate(article['publishedAt']) ?? parseDigestPublishedDate(article['published']) ?? parseDigestPublishedDate(article['created_at']) ?? parseDigestPublishedDate(article['date']) ?? parseDigestPublishedDate(article['timestamp']);

export const Route = createFileRoute('/daily-digest')({
  head: () => ({ meta: [{ title: 'Daily Digest — News Discovery | SocioScope' }, { name: 'description', content: 'Master subtopic registry and controlled SocioAPI News query validation.' }, { property: 'og:title', content: 'Daily Digest — News Discovery | SocioScope' }, { property: 'og:description', content: 'Master subtopic registry and controlled SocioAPI News query validation.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: DailyDigestPage,
});

function DailyDigestPage() {
  const [category, setCategory] = useState<string>(digestCategories[0]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [history, setHistory] = useState<ValidationRow[]>([]);
  const [credits, setCredits] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [queryRows, setQueryRows] = useState<ManagedDigestQuery[]>([]);
  const [executionStatuses, setExecutionStatuses] = useState<Record<string, ExecutionStatus>>({});
  const [managerOpen, setManagerOpen] = useState(false);
  const [editingQuery, setEditingQuery] = useState(false);
  const [savingQuery, setSavingQuery] = useState(false);
  const [draft, setDraft] = useState({ id: '', category: digestCategories[0] as string, subtopic: '', expression: '', rationale: '' });
  const queries = useMemo(() => queryRows.filter(item => item.category === category && item.is_active).sort((a,b) => a.sort_order-b.sort_order), [queryRows, category]);
  const current = queries[Math.min(activeIndex, Math.max(queries.length - 1, 0))] as DigestQuery | undefined;
  const latestByQuery = useMemo(() => {
    const map = new Map<string, ValidationRow>();
    for (const row of history) if (!map.has(row.query_id)) map.set(row.query_id, row);
    return map;
  }, [history]);
  const completedInCategory = queries.filter(query => latestByQuery.has(query.id)).length;

  async function refresh() {
    const [rows, billing, registry, statuses] = await Promise.all([listDigestQueryValidations(), getSocioAPIBilling(), listDigestQueries(), listDigestQueryExecutionStatuses()]);
    setHistory(rows.validations as ValidationRow[]);
    setQueryRows(registry.queries as ManagedDigestQuery[]);
    setExecutionStatuses(Object.fromEntries((statuses.statuses as ExecutionStatus[]).map(item => [item.query_id, item])));
    if (billing.ok) setCredits(billing.billing.remaining_credits);
  }

  function startNewQuery() {
    setEditingQuery(false);
    setDraft({ id: '', category, subtopic: '', expression: '', rationale: '' });
  }

  async function saveQuery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingQuery) return;
    setSavingQuery(true);
    try {
      if (editingQuery) {
        await updateDigestQuery({ data: { ...draft, sort_order: queryRows.find(q => q.id === draft.id)?.sort_order ?? queryRows.filter(q => q.category === draft.category).length + 1 } });
        setMessage('Perubahan subtopik berhasil disimpan.');
      } else {
        const prefixes: Record<string,string> = { 'Politik Nasional':'POL', 'Hukum & Regulasi':'HKM', 'Ekonomi Nasional':'EKO', 'Investasi & Korporasi':'INV', 'Energi & Komoditas':'ENE', 'Sosial':'SOS', 'Internasional':'INT' };
        const prefix = prefixes[draft.category] ?? 'QRY';
        const next = queryRows.filter(q => q.category === draft.category).reduce((max,q) => Math.max(max, Number(q.id.match(/-(\d+)$/)?.[1] ?? 0)), 0) + 1;
        let id = prefix + '-' + String(next).padStart(2,'0');
        if (queryRows.some(q => q.id === id)) id += '-' + crypto.randomUUID().slice(0,6).toUpperCase();
        await createDigestQuery({ data: { ...draft, id, sort_order: queryRows.filter(q => q.category === draft.category).length + 1 } });
        setMessage('Subtopik baru berhasil ditambahkan dengan ID ' + id + '.');
      }
      await refresh();
      setDraft({ id: '', category, subtopic: '', expression: '', rationale: '' });
      setEditingQuery(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Query tidak dapat disimpan.');
    } finally { setSavingQuery(false); }
  }

  async function toggleQuery(query: ManagedDigestQuery) {
    try {
      await setDigestQueryActive({ data: { id: query.id, is_active: !query.is_active } });
      await refresh();
      setMessage(query.id + (query.is_active ? ' dinonaktifkan. Riwayat validasinya tetap tersimpan.' : ' diaktifkan kembali.'));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Status query tidak dapat diubah.'); }
  }
  useEffect(() => {
    let mounted = true;
    Promise.all([listDigestQueryValidations(), getSocioAPIBilling(), listDigestQueries(), listDigestQueryExecutionStatuses()]).then(([rows, billing, registry, statuses]) => {
      if (!mounted) return;
      setHistory(rows.validations as ValidationRow[]);
      setQueryRows(registry.queries as ManagedDigestQuery[]);
      setExecutionStatuses(Object.fromEntries((statuses.statuses as ExecutionStatus[]).map(item => [item.query_id, item])));
      if (billing.ok) setCredits(billing.billing.remaining_credits);
    }).catch(error => setMessage(error instanceof Error ? error.message : 'Gagal memuat registry.')).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  async function runQuery(query: DigestQuery) {
    if (busy) return;
    setBusy(true); setMessage('');
    const setExecution = async (status: 'processing' | 'completed' | 'failed', validationId: string | null = null, error: string | null = null) => {
      const now = new Date().toISOString();
      const row: ExecutionStatus = { query_id: query.id, category: query.category, subtopic: query.subtopic, status, latest_validation_id: validationId, last_error: error, started_at: status === 'processing' ? now : executionStatuses[query.id]?.started_at ?? null, finished_at: status === 'processing' ? null : now, updated_at: now };
      setExecutionStatuses(old => ({ ...old, [query.id]: row }));
      await updateDigestQueryExecutionStatus({ data: { query_id: query.id, category: query.category, subtopic: query.subtopic, status, validation_id: validationId, error } });
    };
    try { await setExecution('processing'); }
    catch (error) { setBusy(false); setMessage(error instanceof Error ? error.message : 'Status proses tidak dapat disimpan.'); return; }
    const end = new Date();
    const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    const before = await getSocioAPIBilling().catch(() => null);
    try {
      const response = await searchSocioAPI({ data: { platform: 'news', action: 'search_post', params: {
        keyword: query.expression, event_type: 'post', start_date: jakartaDate(start), end_date: jakartaDate(end),
        sort_by: 'time', sort_order: 'desc', page: '1',
      } } });
      let payload: Record<string, unknown> = {};
      try { payload = record(JSON.parse(response.payloadJSON)); } catch { /* malformed JSON remains visible as failed status */ }
      const articles = Array.isArray(payload['data']) ? payload['data'].map(record) : [];
      const inWindow = articles.filter(article => { const published = publishedDate(article); return published !== null && published >= start && published <= end; });
      const billingObject = record(payload['billing']);
      const reported = numeric(billingObject['credit_used'] ?? billingObject['credits_used']);
      const after = await getSocioAPIBilling().catch(() => null);
      const beforeBalance = before?.ok ? before.billing.remaining_credits : null;
      const afterBalance = after?.ok ? after.billing.remaining_credits : null;
      const delta = beforeBalance !== null && afterBalance !== null ? Number((beforeBalance - afterBalance).toFixed(4)) : null;
      const samples = inWindow.slice(0, 20).map(article => ({
        id: article['id'] ?? article['event_id'] ?? null,
        title: article['title'] ?? article['headline'] ?? null,
        text: typeof article['text'] === 'string' ? article['text'].slice(0, 3000) : null,
        url: article['url'] ?? null,
        published_at: article['published_at'] ?? article['created_at'] ?? article['date'] ?? null,
        window_match: true,
        domain: article['domain'] ?? null,
        author_name: article['author_name'] ?? null,
      }));
      const apiStatus = String(payload['status'] ?? payload['status_code'] ?? 'unknown');
      const saved = await saveDigestQueryValidation({ data: {
        query_id: query.id, category: query.category, subtopic: query.subtopic, query_expression: query.expression,
        window_start: start.toISOString(), window_end: end.toISOString(), http_status: response.http_status,
        api_status: apiStatus, result_count: inWindow.length, credits_reported: reported,
        billing_before: beforeBalance, billing_after: afterBalance, billing_delta: delta, sample_articles: samples,
      } });
      const requestSucceeded = response.http_status >= 200 && response.http_status < 300 && payload['status'] !== 'error';
      let poolMessage = 'Tidak diimpor: pencarian tidak sukses atau riwayat response tidak tersimpan.';
      if (requestSucceeded && response.synced_search_id) {
        const imported = await importSocioApiSearchToDigestPool({ data: { searchId: response.synced_search_id, validationId: saved.validation.id } });
        poolMessage = 'Article Pool: ' + imported.imported + ' baru, ' + imported.duplicates + ' duplikat, ' + imported.outsideWindow + ' di luar 24 jam, ' + imported.missingDate + ' tanpa tanggal valid.';
      } else if (response.sync_error) {
        poolMessage = 'Article Pool belum terisi karena response SocioAPI tidak berhasil disimpan di riwayat pencarian.';
      }
      if (requestSucceeded) await setExecution('completed', saved.validation.id);
      else await setExecution('failed', saved.validation.id, 'SocioAPI mengembalikan HTTP ' + response.http_status + ' atau status error.');
      setMessage(query.id + (requestSucceeded ? ' selesai.' : ' gagal diproses.') + ' Kandidat API: ' + articles.length + '; terbit dalam 24 jam: ' + inWindow.length + '; di luar rentang: ' + (articles.length - inWindow.length) + '. ' + poolMessage);
      await refresh();
      const next = queries.findIndex((item, index) => index > activeIndex && !latestByQuery.has(item.id));
      if (next >= 0) setActiveIndex(next);
      else setActiveIndex(Math.min(activeIndex + 1, queries.length - 1));
      void saved;
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Query validation gagal.';
      await setExecution('failed', null, detail).catch(() => undefined);
      setMessage(detail);
    } finally { setBusy(false); }
  }

  async function decide(row: ValidationRow, decision: 'relevant' | 'needs_revision' | 'irrelevant') {
    const activation = decision === 'relevant' ? 'approved' : 'disabled';
    try {
      await updateDigestQueryValidationDecision({ data: { id: row.id, relevance_decision: decision, relevance_notes: notes[row.id] ?? '', activation_status: activation } });
      setMessage(`${row.query_id}: keputusan ${decision}; status aktivasi ${activation}.`);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Keputusan tidak dapat disimpan.'); }
  }

  const currentHistory = history.filter(row => row.category === category);
  return <main className="min-h-screen bg-background text-foreground"><div className="min-h-screen lg:flex">
    <AppSidebar credits={credits}/>
    <div className="app-main min-w-0 flex-1"><div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2 text-sm text-muted-foreground"><Activity size={16}/> SocioAPI News Discovery</div><h1 className="mt-2 text-3xl font-bold tracking-tight">Digest via SocioAPI</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Uji query berita SocioAPI per kategori dan subtopik. Setiap hasil pencarian yang sukses otomatis disalin ke Article Pool sebagai kandidat sumber. Persetujuan relevansi tetap dicatat terpisah sebelum penyusunan edisi.</p></div><div className="flex flex-wrap items-center gap-2"><a href="/digest-builder" className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Digest Builder</a><a href="/digest-data" className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Digest Data</a><div className="rounded-lg border px-3 py-2 text-sm"><span className="text-muted-foreground">Saldo SocioAPI </span><strong className="font-mono">{credits === null ? 'N/A' : credits.toLocaleString('en-US')}</strong></div></div></header>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<Database size={18}/>} label="Master query" value={String(queryRows.filter(q => q.is_active).length)} detail="7 kategori utama"/>
        <Metric icon={<Clock3 size={18}/>} label="Search window" value="24 jam" detail="Rolling window, WIB"/>
        <Metric icon={<FlaskConical size={18}/>} label="Kategori aktif diuji" value={category} detail={`${completedInCategory}/${queries.length} query memiliki riwayat`}/>
        <Metric icon={<ShieldCheck size={18}/>} label="Production activation" value="Terpisah" detail="Tidak otomatis masuk edisi"/>
      </section>
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold flex items-center gap-2"><Settings2 size={18}/> Kelola Query / Subtopik</h2><p className="text-sm text-muted-foreground">Master query tersimpan di Supabase. Perubahan di sini langsung digunakan oleh antrean pengujian.</p></div><Button variant="outline" onClick={() => {setManagerOpen(v=>!v); startNewQuery();}}><Settings2 size={16} className="mr-2"/>{managerOpen ? 'Tutup pengelolaan' : 'Buka pengelolaan'}</Button></div>
        {managerOpen && <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)]">
          <div className="space-y-2">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Daftar subtopik ({queryRows.length})</h3><Button size="sm" onClick={startNewQuery}><Plus size={15} className="mr-1"/>Tambah subtopik</Button></div>
            <div className="max-h-[520px] space-y-2 overflow-auto pr-1">
              {queryRows.filter(q=>q.category===category).sort((a,b)=>a.sort_order-b.sort_order).map(q=><div key={q.id} className="flex items-start gap-2 rounded-lg border p-3">
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-muted-foreground">{q.id}</span><span className="text-sm font-medium">{q.subtopic}</span>{!q.is_active&&<span className="rounded-full bg-muted px-2 py-0.5 text-xs">Nonaktif</span>}</div><p className="mt-1 break-words text-xs text-muted-foreground">{q.expression}</p></div>
                <Button size="icon" variant="ghost" aria-label={'Edit '+q.id} onClick={()=>{setEditingQuery(true);setDraft({id:q.id,category:q.category,subtopic:q.subtopic,expression:q.expression,rationale:q.rationale});}}><Pencil size={15}/></Button>
                <Button size="icon" variant="ghost" aria-label={(q.is_active?'Nonaktifkan ':'Aktifkan ')+q.id} onClick={()=>void toggleQuery(q)}><Archive size={15}/></Button>
              </div>)}
            </div>
          </div>
          <form onSubmit={saveQuery} className="space-y-3 rounded-lg border p-4">
            <h3 className="font-semibold">{editingQuery?'Edit subtopik '+draft.id:'Tambah subtopik baru'}</h3>
            <label className="block space-y-1 text-sm"><span>Kategori</span><select className="h-10 w-full rounded-md border bg-background px-3" value={draft.category} onChange={e=>setDraft(v=>({...v,category:e.target.value}))}>{digestCategories.map(item=><option key={item}>{item}</option>)}</select></label>
            <label className="block space-y-1 text-sm"><span>Nama subtopik</span><input required maxLength={200} className="h-10 w-full rounded-md border bg-background px-3" value={draft.subtopic} onChange={e=>setDraft(v=>({...v,subtopic:e.target.value}))}/></label>
            <label className="block space-y-1 text-sm"><span>Ekspresi query SocioAPI</span><textarea required maxLength={1000} rows={4} className="w-full rounded-md border bg-background p-3 font-mono text-sm" value={draft.expression} onChange={e=>setDraft(v=>({...v,expression:e.target.value}))}/></label>
            <label className="block space-y-1 text-sm"><span>Catatan / alasan query</span><textarea maxLength={1000} rows={2} className="w-full rounded-md border bg-background p-3 text-sm" value={draft.rationale} onChange={e=>setDraft(v=>({...v,rationale:e.target.value}))}/></label>
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={savingQuery}><Save size={15} className="mr-1"/>{savingQuery?'Menyimpan…':'Simpan query'}</Button>{editingQuery&&<Button type="button" variant="outline" onClick={startNewQuery}>Batal edit</Button>}</div>
            <p className="text-xs text-muted-foreground">Subtopik yang dinonaktifkan tidak muncul di antrean pencarian. Data dan riwayat pengujiannya tidak dihapus.</p>
          </form>
        </div>}
      </section>
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Query Validation Queue</h2><p className="text-sm text-muted-foreground">Pilih kategori, periksa ekspresi query, lalu jalankan satu per satu. Urutan awal dimulai dari Politik Nasional.</p></div><select aria-label="Kategori Daily Digest" className="h-10 rounded-md border bg-background px-3 text-sm" value={category} onChange={event => {setCategory(event.target.value);setActiveIndex(0);}}>{digestCategories.map(item => <option key={item}>{item}</option>)}</select></div>
        {current && <div className="rounded-lg border p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs text-muted-foreground">{current.id} · {current.category}</p><h3 className="text-lg font-semibold">{current.subtopic}</h3></div><span className="rounded-full border px-2 py-1 text-xs">{activeIndex + 1} / {queries.length}</span></div><div className="rounded-md bg-muted/50 p-3"><p className="mb-2 text-xs text-muted-foreground">SocioAPI query expression</p><code className="break-words text-sm">{current.expression}</code></div><p className="text-sm text-muted-foreground">{current.rationale}</p><div className="grid gap-2 text-xs sm:grid-cols-3"><div className="rounded-md border p-2">Platform <strong className="block">News</strong></div><div className="rounded-md border p-2">Event type <strong className="block">post</strong></div><div className="rounded-md border p-2">Window <strong className="block">Last 24 hours</strong></div></div><Button onClick={() => void runQuery(current)} disabled={busy || loading} className="w-full sm:w-auto"><Search size={16} className="mr-2"/>{busy ? 'Menjalankan query…' : 'Jalankan & simpan ke Article Pool'}</Button></div>}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="flex items-center gap-1"><Square className="h-3.5 w-3.5"/>Belum diproses</span><span className="flex items-center gap-1 text-blue-600"><LoaderCircle className="h-3.5 w-3.5"/>Sedang diproses</span><span className="flex items-center gap-1 text-emerald-600"><CheckSquare2 className="h-3.5 w-3.5"/>Selesai</span><span className="flex items-center gap-1 text-destructive"><XCircle className="h-3.5 w-3.5"/>Gagal</span></div>
        <div className="space-y-2">{queries.map((query,index) => {const status=executionStatuses[query.id]?.status;const statusLabel=status==='completed'?'Selesai diproses':status==='processing'?'Sedang diproses':status==='failed'?'Gagal diproses':'Belum diproses';return <button key={query.id} type="button" onClick={()=>setActiveIndex(index)} className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${current?.id===query.id?'border-primary bg-primary/5':''}`}><span className="text-xs font-mono text-muted-foreground">{query.id}</span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{query.subtopic}</span><span className="block truncate text-xs text-muted-foreground">{query.expression}</span><span className={`mt-1 flex items-center gap-1 text-xs ${status==='completed'?'text-emerald-600':status==='processing'?'text-blue-600':status==='failed'?'text-destructive':'text-muted-foreground'}`}>{status==='completed'?<CheckSquare2 className="h-3.5 w-3.5"/>:status==='processing'?<LoaderCircle className="h-3.5 w-3.5 animate-spin"/>:status==='failed'?<XCircle className="h-3.5 w-3.5"/>:<Square className="h-3.5 w-3.5"/>}{statusLabel}</span>{status==='failed'&&executionStatuses[query.id]?.last_error&&<span className="mt-1 block text-xs text-destructive line-clamp-2">{executionStatuses[query.id]?.last_error}</span>}</span>{current?.id===query.id&&<span className="rounded-full border px-2 py-1 text-xs">Dipilih</span>}</button>;})}</div>
      </section>
      {message && <div role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{message}</div>}
      <section className="space-y-3"><div><h2 className="text-lg font-semibold">Hasil & keputusan relevansi</h2><p className="text-sm text-muted-foreground">Hasil yang lolos rentang waktu 24 jam otomatis masuk Article Pool dengan status kandidat SocioAPI. Persetujuan query tetap menjadi keputusan QA; artikel belum otomatis terhubung ke topik atau edisi.</p></div>
        {loading ? <p className="text-sm text-muted-foreground">Memuat riwayat validasi…</p> : currentHistory.length===0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Belum ada hasil validasi untuk kategori ini. Jalankan query pertama untuk memulai.</div> : currentHistory.map(row=><article key={row.id} className="rounded-xl border bg-card p-4 space-y-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs text-muted-foreground">{row.query_id} · {new Date(row.created_at).toLocaleString('id-ID')}</p><h3 className="font-semibold">{row.subtopic}</h3><code className="text-xs text-muted-foreground">{row.query_expression}</code></div><div className="flex gap-2 text-xs"><span className="rounded-full border px-2 py-1">HTTP {row.http_status ?? '—'}</span><span className="rounded-full border px-2 py-1">{row.result_count} hasil</span></div></div>
          <div className="grid gap-2 sm:grid-cols-3"><Mini label="Kredit dilaporkan" value={row.credits_reported===null?'Tidak dilaporkan':String(row.credits_reported)}/><Mini label="Delta saldo" value={row.billing_delta===null?'Tidak tersedia':String(row.billing_delta)}/><Mini label="Aktivasi" value={row.activation_status}/></div>
          {row.sample_articles.length===0?<p className="text-sm text-muted-foreground">Tidak ada sampel artikel untuk ditinjau.</p>:row.sample_articles.map((article,index)=><div key={String(article['id']??index)} className="rounded-lg border p-3"><p className="text-sm font-medium">{String(article['title']??'Tanpa judul')}</p><p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{String(article['text']??'Isi artikel tidak tersedia dari response.')}</p><div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground"><span>{String(article['domain']??'Domain tidak tersedia')}</span><span>{String(article['published_at']??'Tanggal publikasi tidak tersedia')}</span><span className={article['window_match']===true?'text-emerald-600':'text-amber-600'}>{article['window_match']===true?'Dalam 24 jam':'Di luar / tanggal tak tervalidasi'}</span>{typeof article['url']==='string'&&<a className="text-primary underline" href={article['url']} target="_blank" rel="noreferrer">Buka sumber</a>}</div></div>)}
          <textarea aria-label={`Catatan relevansi ${row.query_id}`} className="min-h-20 w-full rounded-md border bg-background p-3 text-sm" placeholder="Catatan pemeriksaan relevansi (opsional)" value={notes[row.id]??row.relevance_notes??''} onChange={event=>setNotes(old=>({...old,[row.id]:event.target.value}))}/>
          <div className="flex flex-wrap gap-2"><Button size="sm" onClick={()=>void decide(row,'relevant')}>Relevan · Setujui query</Button><Button size="sm" variant="outline" onClick={()=>void decide(row,'needs_revision')}>Perlu revisi</Button><Button size="sm" variant="destructive" onClick={()=>void decide(row,'irrelevant')}>Tidak relevan</Button></div>
        </article>)}
      </section>
    </div></div></div></main>;
}

function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}) {
  return <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground">{icon}<span className="text-xs">{label}</span></div><p className="mt-2 text-xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>;
}
function Mini({label,value}:{label:string;value:string}) { return <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div>; }
