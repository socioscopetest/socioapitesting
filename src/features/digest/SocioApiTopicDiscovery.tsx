import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { discoverSocioApiTopics, importSelectedDiscoverySources } from './topic-discovery.functions';
import { CheckCircle2, Circle, LoaderCircle, Search, Sparkles } from 'lucide-react';

type RegistryQuery = { id: string; category: string; subtopic: string; expression: string; rationale: string; is_active: boolean };
type DiscoveryArticle = { id: string; topic_id: string; title: string; article_url: string | null; publisher: string | null; domain: string | null; published_at: string | null; snippet: string; relevance_reason: string; relevance_score: number; digest_article_id: string | null };
type DiscoveryTopic = { id: string; title: string; category: string; summary: string; relevance_reason: string; relevance_score: number; articles: DiscoveryArticle[] };
type Props = { editionId: string; categories: Array<{ id: string; name: string }>; onImported: (message: string) => Promise<void> | void };

export function SocioApiTopicDiscovery({ editionId, categories, onImported }: Props) {
  const db = supabase as any;
  const [registry, setRegistry] = useState<RegistryQuery[]>([]);
  const [category, setCategory] = useState('');
  const [selectedQueries, setSelectedQueries] = useState<string[]>([]);
  const [runId, setRunId] = useState('');
  const [topics, setTopics] = useState<DiscoveryTopic[]>([]);
  const [selectedArticles, setSelectedArticles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState<{ candidateCount: number; creditsUsed: number | null; model: string } | null>(null);

  const categoryNames = useMemo(() => [...new Set(registry.filter(row => row.is_active).map(row => row.category))], [registry]);
  const visibleQueries = useMemo(() => registry.filter(row => row.is_active && (!category || row.category === category)), [registry, category]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error: queryError } = await db.from('digest_query_registry')
        .select('id,category,subtopic,expression,rationale,is_active')
        .eq('is_active', true).order('category').order('sort_order');
      if (queryError) throw queryError;
      if (active) {
        setRegistry(data ?? []);
        setCategory((data ?? [])[0]?.category ?? '');
      }
      const { data: latest, error: latestError } = await db.from('digest_discovery_runs')
        .select('id,status,article_count,topic_count,credits_used,created_at')
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
        .eq('status', 'completed').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (latestError) throw latestError;
      if (latest && active) {
        await loadRun(latest.id);
        if (active) setMetrics({ candidateCount: latest.article_count, creditsUsed: latest.credits_used, model: 'gemini-2.5-flash' });
      }
    })().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Gagal memuat Query Registry.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function loadRun(id: string) {
    const { data: topicRows, error: topicError } = await db.from('digest_discovery_topics')
      .select('*').eq('run_id', id).order('sort_order');
    if (topicError) throw topicError;
    const ids = (topicRows ?? []).map((row: any) => row.id);
    const { data: articleRows, error: articleError } = ids.length
      ? await db.from('digest_discovery_articles').select('*').in('topic_id', ids).order('relevance_score', { ascending: false })
      : { data: [], error: null };
    if (articleError) throw articleError;
    setRunId(id);
    setTopics((topicRows ?? []).map((row: any) => ({ ...row, articles: (articleRows ?? []).filter((article: any) => article.topic_id === row.id) })));
    setSelectedArticles((articleRows ?? []).filter((article: any) => !article.digest_article_id).map((article: any) => article.id));
  }

  function toggleQuery(id: string) {
    setSelectedQueries(current => current.includes(id) ? current.filter(value => value !== id) : current.length < 5 ? [...current, id] : current);
  }
  function toggleArticle(id: string) {
    setSelectedArticles(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }
  function toggleCard(topic: DiscoveryTopic) {
    const ids = topic.articles.filter(article => !article.digest_article_id).map(article => article.id);
    const allSelected = ids.length > 0 && ids.every(id => selectedArticles.includes(id));
    setSelectedArticles(current => allSelected ? current.filter(id => !ids.includes(id)) : [...new Set([...current, ...ids])]);
  }

  async function runDiscovery() {
    if (!selectedQueries.length) { setError('Pilih minimal satu subtopik query.'); return; }
    if (!window.confirm(`Jalankan ${selectedQueries.length} pencarian SocioAPI News? Setiap query dapat menggunakan kredit SocioAPI. Gemini akan mengelompokkan hasilnya.`)) return;
    setBusy(true); setError(''); setNotice('Mengambil berita dari SocioAPI dan mengelompokkan topik dengan Gemini…');
    try {
      const result = await discoverSocioApiTopics({ data: { queryIds: selectedQueries, editionId } });
      await loadRun(result.runId);
      setMetrics({ candidateCount: result.candidateCount, creditsUsed: result.creditsUsed, model: result.model });
      setNotice(`Discovery selesai: ${result.candidateCount} kandidat, ${result.topicCount} kartu, ${result.articleCount} sumber terpilih oleh clustering. Kredit SocioAPI: ${result.creditsUsed ?? 'tidak dilaporkan'}.`);
      setSelectedQueries([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Discovery gagal.'); setNotice(''); }
    finally { setBusy(false); }
  }

  async function importSelected() {
    if (!runId || !selectedArticles.length) return;
    setBusy(true); setError('');
    try {
      const result = await importSelectedDiscoverySources({ data: { runId, editionId, selectedArticleIds: selectedArticles } });
      await loadRun(runId);
      await onImported(`${result.imported} sumber dari ${result.topicCount} topik dimasukkan ke Digest. Lanjutkan pengaturan editorial di Step 2.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memasukkan sumber terpilih.'); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <section className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="flex items-center gap-2"><Search size={18}/><h2 className="font-semibold">SocioAPI News Discovery · Topic Cards</h2></div><p className="mt-1 text-sm text-muted-foreground">Pilih subtopik yang ingin dicari. Maksimal 5 query per proses untuk mengendalikan penggunaan kredit.</p></div>
        <span className="rounded-full border px-3 py-1 text-xs">Jendela 24 jam</span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-[220px_1fr]">
        <div><label className="text-sm font-medium">Kategori Query</label><select value={category} onChange={event=>setCategory(event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">Semua kategori</option>{categoryNames.map(name=><option key={name} value={name}>{name}</option>)}</select><p className="mt-2 text-xs text-muted-foreground">{selectedQueries.length}/5 query dipilih</p></div>
        <div className="max-h-64 space-y-2 overflow-auto rounded-lg border p-3">
          {loading ? <p className="text-sm text-muted-foreground">Memuat registry…</p> : visibleQueries.map(query=><label key={query.id} className="flex cursor-pointer items-start gap-2 rounded-md p-2 hover:bg-muted/50">
            <input type="checkbox" checked={selectedQueries.includes(query.id)} disabled={!selectedQueries.includes(query.id)&&selectedQueries.length>=5} onChange={()=>toggleQuery(query.id)} className="mt-1"/>
            <span className="min-w-0 flex-1"><strong className="block text-sm">{query.id} · {query.subtopic}</strong><span className="block text-xs text-muted-foreground">{query.expression}</span></span>
          </label>)}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2"><Button onClick={()=>void runDiscovery()} disabled={busy||loading||selectedQueries.length===0}><Search size={15} className="mr-2"/>{busy?'Mengambil & mengelompokkan…':'Ambil Berita & Kelompokkan Topik'}</Button><span className="text-xs text-muted-foreground">SocioAPI mengambil berita · Gemini {metrics?.model || 'gemini-2.5-flash'} melakukan clustering.</span></div>
    </section>

    {metrics&&<div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Kandidat masuk clustering</p><strong className="text-xl">{metrics.candidateCount}</strong></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Kredit SocioAPI</p><strong className="text-xl">{metrics.creditsUsed ?? '—'}</strong></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Kartu topik</p><strong className="text-xl">{topics.length}</strong></div></div>}

    {topics.length>0&&<section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Hasil Topic Cards</h2><p className="text-xs text-muted-foreground">Maksimal 4 sumber per kartu. Hanya artikel dengan skor relevansi minimal 80 yang ditampilkan.</p></div><Button onClick={()=>void importSelected()} disabled={busy||selectedArticles.length===0}>Masukkan {selectedArticles.length} sumber ke Digest</Button></div>
      {topics.map(topic=><article key={topic.id} className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="text-xs font-medium text-primary">{topic.category}</p><h3 className="mt-1 text-lg font-semibold">{topic.title}</h3><p className="mt-1 text-sm text-muted-foreground">{topic.summary||topic.relevance_reason}</p></div><div className="flex items-center gap-2 text-xs text-muted-foreground"><span>Relevansi topik {topic.relevance_score}/100</span><Button size="sm" variant="outline" onClick={()=>toggleCard(topic)}>Pilih semua sumber</Button></div></div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {topic.articles.slice(0,4).map(article=><label key={article.id} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${selectedArticles.includes(article.id)?'border-primary bg-primary/5':''}`}>
            <input type="checkbox" checked={selectedArticles.includes(article.id)} disabled={Boolean(article.digest_article_id)} onChange={()=>toggleArticle(article.id)} className="mt-1"/>
            <span className="min-w-0 flex-1"><strong className="block text-sm">{article.title}</strong><span className="mt-1 block text-xs text-muted-foreground">{article.publisher||article.domain||'Media tidak diketahui'} · {article.published_at?new Date(article.published_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'Tanggal tidak tersedia'}</span><span className="mt-1 block text-xs text-muted-foreground">Relevansi {article.relevance_score}/100 · {article.relevance_reason}</span>{article.snippet&&<span className="mt-2 block text-xs">{article.snippet.slice(0,280)}</span>}{article.article_url&&<a href={article.article_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-primary underline" onClick={event=>event.stopPropagation()}>Buka artikel</a>}{article.digest_article_id&&<span className="mt-2 block text-xs text-emerald-600">Sudah dimasukkan ke Digest</span>}</span>
          </label>)}
        </div>
      </article>)}
    </section>}
    {busy&&<p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin"/>Proses berjalan. Jangan tutup halaman.</p>}
    {notice&&<p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{notice}</p>}
    {error&&<p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
    <p className="text-xs text-muted-foreground">Sumber hasil discovery disimpan terpisah. Artikel hanya masuk ke struktur Digest setelah kamu memilihnya. Step 2–5 tetap menggunakan struktur kategori, topik, TOC, dan editor yang sudah ada.</p>
  </div>;
}
