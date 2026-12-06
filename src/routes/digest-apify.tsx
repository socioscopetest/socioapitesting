import { createFileRoute } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, Database, FileText, FlaskConical, History, Layers3, Newspaper, RefreshCw, Save, Search, Settings2, ShieldCheck } from 'lucide-react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { checkApifyConnection } from '@/features/monitoring/search.functions';
import { supabase } from '@/integrations/supabase/client';
import { seedApifyQueries, updateApifyQuery, startApifyQaRun, startApifyBusinessTopicQaRun, refreshApifyRun, importApifyRunDataset } from '@/features/apify-digest/apify.functions';
import { digestCategories } from '@/features/digest/query-registry';
import { GoogleNewsBusinessEditor } from '@/features/apify-digest/google-news-business-editor';

type Tab = 'overview' | 'queries' | 'runner' | 'google-news' | 'articles' | 'clusters' | 'runs' | 'settings';
type Row = Record<string, any>;
const db = supabase as any;
const tabs: Array<{id:Tab;label:string;icon:typeof Activity}> = [
  {id:'overview',label:'Overview',icon:Activity},{id:'queries',label:'Query Manager',icon:Search},
  {id:'runner',label:'Actor Runner',icon:FlaskConical},{id:'google-news',label:'Google News Cards',icon:Layers3},{id:'articles',label:'Articles',icon:Newspaper},
  {id:'clusters',label:'Clusters',icon:Layers3},{id:'runs',label:'Run History',icon:History},
  {id:'settings',label:'Settings',icon:Settings2},
];
const fmtDate = (value: unknown) => value ? new Date(String(value)).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}) : '—';
const money = (value: unknown) => typeof value === 'number' ? '$'+value.toFixed(4) : value ? '$'+Number(value).toFixed(4) : 'Belum dilaporkan';
const errText = (error: unknown) => error instanceof Error ? error.message : 'Operasi gagal. Silakan coba lagi.';

export const Route = createFileRoute('/digest-apify')({
  head: () => ({ meta: [{title:'Digest Apify — SocioScope'},{name:'description',content:'Google News discovery terpisah melalui Apify.'}, { property: 'og:title', content: 'Digest Apify — SocioScope' }, { property: 'og:description', content: 'Google News discovery terpisah melalui Apify.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: DigestApifyPage,
});

function DigestApifyPage() {
  const [tab,setTab] = useState<Tab>('overview');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [connection,setConnection] = useState<Awaited<ReturnType<typeof checkApifyConnection>>|null>(null);
  const [queries,setQueries] = useState<Row[]>([]);
  const [validations,setValidations] = useState<Row[]>([]);
  const [runs,setRuns] = useState<Row[]>([]);
  const [articles,setArticles] = useState<Row[]>([]);
  const [clusters,setClusters] = useState<Row[]>([]);
  const [settings,setSettings] = useState<Row|null>(null);
  const [category,setCategory] = useState<string>('Semua kategori');
  const [querySearch,setQuerySearch] = useState('');
  const [articleSearch,setArticleSearch] = useState('');
  const [articleCategory,setArticleCategory] = useState('Semua kategori');
  const [articleSource,setArticleSource] = useState('Semua sumber');
  const [articleDateFrom,setArticleDateFrom] = useState('');
  const [articleDateTo,setArticleDateTo] = useState('');
  const [selectedQueryId,setSelectedQueryId] = useState('');
  const [expression,setExpression] = useState('');
  const [queryStatus,setQueryStatus] = useState<'disabled'|'qa'|'approved'>('disabled');
  const [queryNote,setQueryNote] = useState('');
  const [maxItems,setMaxItems] = useState(10);
  const [dateFrom,setDateFrom] = useState('');
  const [dateTo,setDateTo] = useState('');
  const [selectedRun,setSelectedRun] = useState('');
  const [clusterName,setClusterName] = useState('');
  const [clusterKeywords,setClusterKeywords] = useState('');
  const [clusterArticle,setClusterArticle] = useState('');
  const [selectedCluster,setSelectedCluster] = useState('');
  const [articlePage,setArticlePage] = useState(0);

  const refresh = useCallback(async () => {
    const [q,v,r,a,c,s] = await Promise.all([
      db.from('apify_digest_queries').select('*').order('category').order('query_key'),
      db.from('apify_digest_query_validations').select('*').order('created_at',{ascending:false}).limit(100),
      db.from('apify_digest_runs').select('*').eq('environment','qa').order('created_at',{ascending:false}).limit(100),
      db.from('apify_digest_articles').select('*').eq('environment','qa').order('published_at',{ascending:false}).limit(500),
      db.from('apify_digest_clusters').select('*').eq('environment','qa').order('created_at',{ascending:false}),
      db.from('apify_digest_settings').select('*').maybeSingle(),
    ]);
    for (const result of [q,v,r,a,c,s]) if (result.error) throw new Error(result.error.message);
    setQueries(q['data']??[]); setValidations(v['data']??[]); setRuns(r['data']??[]);
    setArticles(a['data']??[]); setClusters(c['data']??[]); setSettings(s.data??null);
    if (s.data?.default_max_items) setMaxItems(s.data.default_max_items);
  },[]);

  useEffect(() => {
    let active=true;
    (async()=>{
      const {data:existing,error:queryError}=await db.from('apify_digest_queries').select('id').limit(1);
      if(queryError)throw new Error(queryError.message);
      if(!existing?.length)await seedApifyQueries();
      const [,connectionResult]=await Promise.all([refresh(),checkApifyConnection()]);
      if(active)setConnection(connectionResult);
    })().catch(cause=>{if(active)setError(errText(cause));})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[refresh]);

  const selectedQuery = queries.find(q=>q['id']===selectedQueryId) ?? null;
  const filteredQueries = useMemo(()=>queries.filter(q=>(category==='Semua kategori'||q['category']===category)&&(!querySearch||[q['query_key'],q['subtopic'],q['expression']].join(' ').toLowerCase().includes(querySearch.toLowerCase()))),[queries,category,querySearch]);
  const articleSources = useMemo(()=>[...new Set(articles.map(a=>String(a['source']??'')).filter(Boolean))].sort(),[articles]);
  const filteredArticles = useMemo(()=>articles.filter(a=>{
    const query=queries.find(q=>q['id']===a['query_id']);
    const published=a['published_at']?new Date(a['published_at']):null;
    const matchesSearch=!articleSearch||[a['title'],a['source'],a['publisher_url']].join(' ').toLowerCase().includes(articleSearch.toLowerCase());
    const businessTopic=runs.find(r=>r['id']===a['run_id'])?.['input']?.topics?.includes('BUSINESS')===true;
    const matchesCategory=articleCategory==='Semua kategori'||query?.['category']===articleCategory||(articleCategory==='Google News – Bisnis'&&businessTopic);
    const matchesSource=articleSource==='Semua sumber'||a['source']===articleSource;
    const matchesFrom=!articleDateFrom||(published!==null&&!Number.isNaN(published.getTime())&&published>=new Date(articleDateFrom+'T00:00:00'));
    const matchesTo=!articleDateTo||(published!==null&&!Number.isNaN(published.getTime())&&published<=new Date(articleDateTo+'T23:59:59'));
    return matchesSearch&&matchesCategory&&matchesSource&&matchesFrom&&matchesTo;
  }),[articles,articleSearch,articleCategory,articleSource,articleDateFrom,articleDateTo,queries,runs]);
  const totalCost = runs.reduce((sum,r)=>sum+(typeof r['cost_usd']==='number'?r['cost_usd']:0),0);
  const qaCount = queries.filter(q=>q['status']==='qa').length;
  const approvedCount = queries.filter(q=>q['status']==='approved').length;

  async function runAction(action:()=>Promise<unknown>,success:string) {
    setBusy(true);setError('');setNotice('');
    try {await action();setNotice(success);await refresh();}
    catch(cause){setError(errText(cause));}
    finally{setBusy(false);}
  }
  async function seedRegistry() {
    await runAction(async()=>{const result=await seedApifyQueries();setNotice(`Registry diperiksa: ${result.total} query tersedia; ${result.inserted} baris baru.`);},'Registry berhasil disiapkan.');
  }
  function editQuery(q:Row) {
    setSelectedQueryId(q['id']);setExpression(q['expression']);setQueryStatus(q['status']);setQueryNote('');
    setTab('queries');
  }
  async function saveQuery() {
    if(!selectedQueryId)return;
    await runAction(async()=>{await updateApifyQuery({data:{id:selectedQueryId,expression, status:queryStatus,note:queryNote}});},'Query dan riwayat validasi tersimpan.');
  }
  async function verifyConnection() {
    setBusy(true);setError('');
    try {setConnection(await checkApifyConnection());setNotice('Pemeriksaan koneksi selesai; tidak menjalankan Actor.');}
    catch(cause){setError(errText(cause));}
    finally{setBusy(false);}
  }
  async function startRun() {
    if(!selectedQueryId)return;
    const query=queries.find(q=>q['id']===selectedQueryId);
    if(!query||query['status']==='disabled'){setError('Pilih query dengan status QA atau approved.');return;}
    const confirmed=window.confirm(
      'KONFIRMASI BIAYA APIFY\n\nEnvironment: QA\nQuery: '+query['query_key']+' — '+query['subtopic']+
      '\nMaksimum artikel: '+maxItems+'\nRegion/bahasa: Indonesia (ID:id)\nResolve publisher URL: OFF\nLoad article page: OFF\n\nApify dapat mengenakan biaya start run dan biaya per hasil. Biaya aktual akan dicatat setelah run. Lanjutkan?'
    );
    if(!confirmed)return;
    await runAction(async()=>{
      const result=await startApifyQaRun({data:{queryId:selectedQueryId,environment:'qa',maxItems,dateFrom:dateFrom||undefined,dateTo:dateTo||undefined,openEndedDateRange:false,confirmCharges:true}});
      setSelectedRun(result.id);
      setNotice('Run QA dikirim ke Apify. Pantau status di Run History.');
    },'Run QA berhasil dibuat.');
  }
  async function startBusinessTopicRun() {
    const confirmed=window.confirm(
      'KONFIRMASI BIAYA APIFY — GOOGLE NEWS BISNIS\\n\\nSumber: Google News topic BUSINESS (tab Bisnis resmi)\\nEnvironment: QA\\nMaksimum artikel: '+maxItems+'\\nRegion/bahasa: Indonesia (ID:id)\\nKeyword: tidak digunakan\\nResolve publisher URL: OFF\\nLoad article page: OFF\\n\\nBiaya Actor start dan per artikel dapat berlaku. Lanjutkan?'
    );
    if(!confirmed)return;
    await runAction(async()=>{
      const result=await startApifyBusinessTopicQaRun({data:{environment:'qa',maxItems,dateFrom:dateFrom||undefined,dateTo:dateTo||undefined,confirmCharges:true}});
      setSelectedRun(result.id);
      setNotice('Run QA Google News Bisnis dikirim ke Apify. Pantau status di Run History.');
    },'Run QA Google News Bisnis berhasil dibuat.');
  }
  async function updateRun(id:string) {
    await runAction(async()=>{
      const status=await refreshApifyRun({data:{runId:id}});
      if(status.status==='SUCCEEDED') {
        const imported=await importApifyRunDataset({data:{runId:id}});
        setNotice('Run selesai. Artikel baru: '+imported.inserted+'; duplikat: '+imported.duplicates+'.');
      } else setNotice('Status run diperbarui: '+status.status+'. Biaya aktual: '+money(status.cost_usd));
    },'Status run diperbarui.');
  }
  async function saveSettings() {
    const {data:userResult}=await supabase.auth.getUser();
    if(!userResult.user){setError('Sesi login tidak ditemukan.');return;}
    await runAction(async()=>{
      const {error:saveError}=await db.from('apify_digest_settings').upsert({
        user_id:userResult.user.id,default_max_items:maxItems,fetch_article_details:false,fetch_article_page:false,production_unlocked:false,updated_at:new Date().toISOString()
      },{onConflict:'user_id'});
      if(saveError)throw new Error(saveError.message);
    },'Pengaturan QA tersimpan. Production tetap terkunci.');
  }
  async function createCluster() {
    if(!clusterName.trim()||!clusterKeywords.trim()){setError('Nama cluster dan minimal satu keyword wajib diisi.');return;}
    await runAction(async()=>{
      const {error:createError}=await db.from('apify_digest_clusters').insert({
        environment:'qa',name:clusterName.trim(),keywords:clusterKeywords.split(',').map((k:string)=>k.trim()).filter(Boolean),method:'manual'
      });
      if(createError)throw new Error(createError.message);
      setClusterName('');setClusterKeywords('');
    },'Cluster QA berhasil dibuat.');
  }
  async function assignArticle() {
    if(!selectedCluster||!clusterArticle){setError('Pilih cluster dan artikel terlebih dahulu.');return;}
    await runAction(async()=>{
      const {data:userResult}=await supabase.auth.getUser();
      if(!userResult.user)throw new Error('Sesi login tidak ditemukan.');
      const {error:assignError}=await db.from('apify_digest_cluster_articles').upsert({
        cluster_id:selectedCluster,article_id:clusterArticle,user_id:userResult.user.id,environment:'qa',assigned_by:'manual'
      });
      if(assignError)throw new Error(assignError.message);
    },'Artikel berhasil ditautkan ke cluster.');
  }

  return <div className="app-shell">
    <AppSidebar />
    <main className="app-main min-w-0 flex-1 space-y-6 p-5 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground"><Newspaper size={16}/> News Intelligence / Apify</div>
          <h1 className="text-2xl font-bold tracking-tight">Digest Apify</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Workspace berita independen berbasis Google News Scraper. Data Apify tidak masuk ke Daily Digest atau tabel SocioAPI.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"><span className="h-2 w-2 rounded-full bg-emerald-500"/> QA only · Production terkunci</div>
      </header>

      <section className="flex flex-wrap gap-2 border-b pb-3">
        {tabs.map(item=><button key={item.id} onClick={()=>setTab(item.id)} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${tab===item.id?'bg-primary text-primary-foreground':'border hover:bg-muted'}`}><item.icon size={15}/>{item.label}</button>)}
      </section>

      {(notice||error)&&<div role={error?'alert':'status'} className={`rounded-lg border p-3 text-sm ${error?'border-destructive/50 text-destructive':'border-emerald-600/30'}`}>{error||notice}<button className="float-right underline" onClick={()=>{setError('');setNotice('');}}>Tutup</button></div>}
      {loading&&<p className="text-sm text-muted-foreground">Memuat data Digest Apify…</p>}

      {tab==='overview'&&<div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Query registry" value={queries.length} detail="Dari 7 kategori Daily Digest"/>
          <Metric label="Status QA" value={qaCount} detail={approvedCount+' query approved untuk QA'}/>
          <Metric label="Artikel QA" value={articles.length} detail="Deduplikasi per environment"/>
          <Metric label="Biaya aktual" value={money(totalCost)} detail="Total run yang melaporkan usage"/>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border bg-card p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Koneksi Apify</h2><Button size="sm" variant="outline" onClick={verifyConnection} disabled={busy}><RefreshCw size={14} className="mr-2"/>Uji koneksi</Button></div>
            <p className="mt-3 flex items-center gap-2 text-sm">{connection?.ok?<CheckCircle2 className="text-emerald-600" size={17}/>:<CircleAlert className="text-amber-600" size={17}/>} {connection?.ok?'Autentikasi berhasil':'Belum diverifikasi pada sesi ini'}</p>
            {connection?.username&&<p className="mt-1 text-sm text-muted-foreground">Akun: <strong>{connection.username}</strong></p>}
            <p className="mt-2 text-xs text-muted-foreground">Pemeriksaan akun tidak menjalankan Actor dan tidak menggunakan kredit scraping.</p>
          </section>
          <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">QA / Production isolation</h2><div className="mt-3 flex items-center gap-2 text-sm"><FlaskConical size={16}/> QA <strong className="text-emerald-600">tersedia</strong></div><div className="mt-2 flex items-center gap-2 text-sm"><ShieldCheck size={16}/> Production <strong className="text-amber-600">terkunci</strong></div><p className="mt-2 text-xs text-muted-foreground">Tidak ada sinkronisasi otomatis ke edisi Daily Digest.</p></section>
        </div>
        <div className="rounded-xl border p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Query registry tujuh kategori</h2><p className="text-sm text-muted-foreground">Salin master subtopik ke ruang Apify dengan status awal disabled.</p></div><Button onClick={seedRegistry} disabled={busy}><Database size={15} className="mr-2"/>Import registry</Button></div><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{digestCategories.map(c=><div key={c} className="rounded-lg border p-3 text-sm">{c}<span className="mt-1 block text-xs text-muted-foreground">{queries.filter(q=>q['category']===c).length} query</span></div>)}</div></div>
      </div>}

      {tab==='queries'&&<div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="min-w-0 rounded-xl border bg-card p-4"><div className="flex flex-wrap gap-2"><input value={querySearch} onChange={e=>setQuerySearch(e.target.value)} placeholder="Cari subtopik atau query…" className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"/><select value={category} onChange={e=>setCategory(e.target.value)} className="h-10 rounded-md border bg-background px-3 text-sm"><option>Semua kategori</option>{digestCategories.map(c=><option key={c}>{c}</option>)}</select></div>
          <div className="mt-3 max-h-[620px] space-y-2 overflow-auto">{filteredQueries.map(q=><button key={q['id']} onClick={()=>editQuery(q)} className={`w-full rounded-lg border p-3 text-left ${selectedQueryId===q['id']?'border-primary bg-primary/5':''}`}><div className="flex items-start justify-between gap-2"><span className="text-xs font-mono text-muted-foreground">{q['query_key']} · {q['category']}</span><Status value={q['status']}/></div><p className="mt-1 text-sm font-semibold">{q['subtopic']}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{q['expression']}</p></button>)}</div>
        </section>
        <section className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Editor Query</h2>{selectedQuery?<><p className="mt-1 text-xs text-muted-foreground">{selectedQuery['query_key']} · {selectedQuery['subtopic']}</p><label className="mt-4 block text-sm font-medium">Ekspresi pencarian</label><textarea value={expression} onChange={e=>setExpression(e.target.value)} rows={5} className="mt-1 w-full rounded-md border bg-background p-3 text-sm"/><label className="mt-3 block text-sm font-medium">Status</label><select value={queryStatus} onChange={e=>setQueryStatus(e.target.value as typeof queryStatus)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="disabled">Disabled</option><option value="qa">QA — boleh diuji</option><option value="approved">Approved — tetap hanya QA</option></select><label className="mt-3 block text-sm font-medium">Catatan validasi</label><textarea value={queryNote} onChange={e=>setQueryNote(e.target.value)} rows={2} placeholder="Catatan keputusan atau perubahan…" className="mt-1 w-full rounded-md border bg-background p-3 text-sm"/><Button className="mt-3 w-full" onClick={saveQuery} disabled={busy}><Save size={15} className="mr-2"/>Simpan query</Button></>:<p className="mt-4 text-sm text-muted-foreground">Pilih satu query untuk mengedit ekspresi dan statusnya.</p>}
          <div className="mt-6 border-t pt-4"><h3 className="font-semibold">Riwayat validasi terbaru</h3><div className="mt-2 max-h-48 space-y-2 overflow-auto">{validations.slice(0,10).map(v=><div key={v['id']} className="rounded-md bg-muted/40 p-2 text-xs"><strong>{queries.find(q=>q['id']===v['query_id'])?.['query_key']??'Query'}</strong> · {v['from_status']??'baru'} → {v['to_status']}<p className="text-muted-foreground">{fmtDate(v['created_at'])} · {v['note']||'Tanpa catatan'}</p></div>)}{!validations.length&&<p className="text-xs text-muted-foreground">Belum ada perubahan status.</p>}</div></div>
        </section>
      </div>}

      {tab==='runner'&&<section className="max-w-3xl rounded-xl border bg-card p-5">
        <div className="flex items-center gap-2"><FlaskConical size={18}/><h2 className="font-semibold">Google News — Tab Bisnis</h2></div>
        <p className="mt-2 text-sm text-muted-foreground">Sumber khusus dari kategori resmi Google News <strong>BUSINESS</strong>, bukan pencarian keyword. Region/bahasa: Indonesia (ID:id). Hasil disimpan di Article Store environment QA dan tidak masuk ke Daily Digest produksi.</p>
        <div className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm"><p className="font-semibold">Konfigurasi sumber</p><p className="mt-1">topics: BUSINESS · query: kosong · bahasa: ID:id</p><p className="text-muted-foreground">Actor: lhotanova/google-news-scraper · Resolve URL: OFF · Article page: OFF</p></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div><label className="text-sm font-medium">Maksimum artikel (1–20)</label><input type="number" min={1} max={20} value={maxItems} onChange={e=>setMaxItems(Math.max(1,Math.min(20,Number(e.target.value)||1)))} className="mt-1 h-10 w-full rounded-md border bg-background px-3"/></div>
          <div><label className="text-sm font-medium">Tanggal mulai (opsional)</label><input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3"/></div>
          <div><label className="text-sm font-medium">Tanggal akhir (opsional)</label><input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} min={dateFrom||undefined} className="mt-1 h-10 w-full rounded-md border bg-background px-3"/></div>
        </div>
        <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><strong>Konfirmasi biaya diperlukan.</strong><p className="mt-1 text-muted-foreground">Harga tier Free yang tertera: $0,005 biaya mulai Actor dan $0,002 per artikel. Harga akun dapat berbeda. Batas hasil 20; add-on berbayar dinonaktifkan. Biaya aktual dicatat dari respons Apify.</p></div>
        <Button className="mt-4" onClick={startBusinessTopicRun} disabled={busy}><FlaskConical size={15} className="mr-2"/>Uji tab Bisnis di QA</Button>
        <p className="mt-3 text-xs text-muted-foreground">Tidak ada Actor yang dijalankan saat membuka halaman. Tombol hanya mengirim run setelah konfirmasi biaya.</p>
      </section>}
      {tab==='google-news'&&<GoogleNewsBusinessEditor/>}
      {tab==='articles'&&<section className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Article Store · QA</h2><input value={articleSearch} onChange={e=>{setArticleSearch(e.target.value);setArticlePage(0);}} placeholder="Cari judul atau publisher…" className="h-10 w-full max-w-sm rounded-md border bg-background px-3 text-sm"/></div><div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4"><select value={articleCategory} onChange={e=>{setArticleCategory(e.target.value);setArticlePage(0);}} className="h-10 rounded-md border bg-background px-3 text-sm"><option>Semua kategori</option><option>Google News – Bisnis</option>{digestCategories.map(c=><option key={c}>{c}</option>)}</select><select value={articleSource} onChange={e=>{setArticleSource(e.target.value);setArticlePage(0);}} className="h-10 rounded-md border bg-background px-3 text-sm"><option>Semua sumber</option>{articleSources.map(s=><option key={s}>{s}</option>)}</select><input aria-label="Tanggal mulai artikel" type="date" value={articleDateFrom} onChange={e=>{setArticleDateFrom(e.target.value);setArticlePage(0);}} className="h-10 rounded-md border bg-background px-3 text-sm"/><input aria-label="Tanggal akhir artikel" type="date" value={articleDateTo} min={articleDateFrom||undefined} onChange={e=>{setArticleDateTo(e.target.value);setArticlePage(0);}} className="h-10 rounded-md border bg-background px-3 text-sm"/></div><div className="mt-4 space-y-2">{filteredArticles.slice(articlePage*30,(articlePage+1)*30).map(a=><article key={a['id']} className="rounded-lg border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium">{a['title']||'(Tanpa judul)'}</p><p className="mt-1 text-xs text-muted-foreground">{a['source']||'Sumber tidak tersedia'} · {fmtDate(a['published_at'])}</p></div><span className="rounded-full border px-2 py-1 text-xs">QA</span></div><div className="mt-2 flex flex-wrap gap-3 text-xs"><a className="text-primary underline" href={a['publisher_url']||a['google_news_url']} target="_blank" rel="noreferrer">Buka artikel</a><span className="text-muted-foreground">Dedupe: {String(a['dedupe_key']).slice(0,36)}</span></div></article>)}{!filteredArticles.length&&<p className="py-8 text-center text-sm text-muted-foreground">Belum ada artikel. Jalankan Actor QA dan impor dataset terlebih dahulu.</p>}</div><div className="mt-4 flex items-center justify-between text-sm"><span>{filteredArticles.length} artikel</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={articlePage===0} onClick={()=>setArticlePage(p=>p-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={(articlePage+1)*30>=filteredArticles.length} onClick={()=>setArticlePage(p=>p+1)}>Berikutnya</Button></div></div></section>}

      {tab==='clusters'&&<div className="grid gap-4 lg:grid-cols-2"><section className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Buat cluster manual · QA</h2><label className="mt-3 block text-sm">Nama cluster</label><input value={clusterName} onChange={e=>setClusterName(e.target.value)} className="mt-1 h-10 w-full rounded-md border bg-background px-3"/><label className="mt-3 block text-sm">Kata kunci (pisahkan koma)</label><textarea value={clusterKeywords} onChange={e=>setClusterKeywords(e.target.value)} rows={3} className="mt-1 w-full rounded-md border bg-background p-3"/><Button className="mt-3" onClick={createCluster} disabled={busy}>Buat cluster</Button></section><section className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Tautkan artikel ke cluster</h2><select value={selectedCluster} onChange={e=>setSelectedCluster(e.target.value)} className="mt-3 h-10 w-full rounded-md border bg-background px-3"><option value="">Pilih cluster</option>{clusters.map(c=><option key={c['id']} value={c['id']}>{c['name']}</option>)}</select><select value={clusterArticle} onChange={e=>setClusterArticle(e.target.value)} className="mt-3 h-10 w-full rounded-md border bg-background px-3"><option value="">Pilih artikel</option>{articles.map(a=><option key={a['id']} value={a['id']}>{a['title']}</option>)}</select><Button className="mt-3" onClick={assignArticle} disabled={busy}>Tautkan artikel</Button></section><section className="rounded-xl border bg-card p-4 lg:col-span-2"><h2 className="font-semibold">Cluster QA</h2><div className="mt-3 grid gap-2 sm:grid-cols-2">{clusters.map(c=><article key={c['id']} className="rounded-lg border p-3"><h3 className="font-medium">{c['name']}</h3><p className="mt-1 text-xs text-muted-foreground">{(c['keywords']??[]).join(', ')}</p><p className="mt-2 text-xs">Metode: {c['method']} · QA</p></article>)}{!clusters.length&&<p className="text-sm text-muted-foreground">Belum ada cluster QA.</p>}</div></section></div>}

      {tab==='runs'&&<section className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Riwayat Actor Run · QA</h2><Button size="sm" variant="outline" onClick={()=>void refresh().catch(cause=>setError(errText(cause)))}><RefreshCw size={14} className="mr-2"/>Refresh data</Button></div><div className="mt-3 space-y-2">{runs.map(r=><article key={r['id']} className={`rounded-lg border p-3 ${selectedRun===r['id']?'border-primary':''}`}><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">{queries.find(q=>q['id']===r['query_id'])?.['query_key']??'Query'} · {r['actor_name']}</p><p className="text-xs text-muted-foreground">{fmtDate(r['created_at'])} · {r['item_count']} artikel · {money(r['cost_usd'])}</p></div><Status value={r['status']}/></div><p className="mt-1 break-all text-xs text-muted-foreground">Run: {r['apify_run_id']||r['id']} · Dataset: {r['dataset_id']||'menunggu'}</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>void updateRun(r['id'])} disabled={busy||['SUCCEEDED','FAILED','ABORTED','TIMED-OUT'].includes(r['status'])}>Perbarui status / impor dataset</Button><Button size="sm" variant="ghost" onClick={()=>setSelectedRun(r['id'])}>Pilih</Button></div>{r['status_message']&&<p className="mt-2 text-xs text-muted-foreground">{r['status_message']}</p>}</article>)}{!runs.length&&<p className="py-8 text-center text-sm text-muted-foreground">Belum ada run. Tidak ada Actor yang dijalankan saat setup.</p>}</div></section>}

      {tab==='settings'&&<section className="max-w-2xl rounded-xl border bg-card p-5"><div className="flex items-center gap-2"><Settings2 size={18}/><h2 className="font-semibold">Pengaturan Digest Apify</h2></div><label className="mt-4 block text-sm font-medium">Default maksimum artikel per run</label><input type="number" min={1} max={20} value={maxItems} onChange={e=>setMaxItems(Math.max(1,Math.min(20,Number(e.target.value)||1)))} className="mt-1 h-10 w-full rounded-md border bg-background px-3"/><div className="mt-4 space-y-2 rounded-lg border p-3 text-sm"><p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-emerald-600"/> fetchArticleDetails: OFF</p><p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-emerald-600"/> fetchArticlePage: OFF</p><p className="flex items-center gap-2"><ShieldCheck size={15}/> Production: LOCKED</p></div><Button className="mt-4" onClick={saveSettings} disabled={busy}><Save size={15} className="mr-2"/>Simpan pengaturan</Button><p className="mt-3 text-xs text-muted-foreground">Pengaturan disimpan pada apify_digest_settings dan tidak mengubah konfigurasi Daily Digest.</p></section>}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground"><span>Database: {loading?'memeriksa…':'Supabase tersambung'} · Workspace terpisah</span><span>Production terkunci · Daily Digest dan SocioAPI tidak diubah</span></footer>
    </main>
  </div>;
}

function Metric({label,value,detail}:{label:string;value:string|number;detail:string}) {
  return <article className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></article>;
}
function Status({value}:{value:string}) {
  const tone=value==='qa'||value==='approved'||value==='SUCCEEDED'?'border-emerald-600/40 text-emerald-700':value==='FAILED'||value==='disabled'?'border-muted text-muted-foreground':'border-amber-600/40 text-amber-700';
  return <span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-medium ${tone}`}>{value}</span>;
}
