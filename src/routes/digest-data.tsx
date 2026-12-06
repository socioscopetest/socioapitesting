import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { Download, Search } from 'lucide-react';

export const Route = createFileRoute('/digest-data')({
  head: () => ({ meta: [{ title: 'Digest Data Archive | SocioScope' }, { name: 'description', content: 'Arsip dan pencarian edisi Daily Executive Digest.' }] }),
  component: DigestDataPage,
});
const db = supabase as any;

function DigestDataPage() {
  const [editions,setEditions] = useState<any[]>([]);
  const [query,setQuery] = useState('');
  const [status,setStatus] = useState('all');
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  useEffect(()=>{ let active=true; (async()=>{
    const {data:auth}=await supabase.auth.getUser();
    if(!auth.user) throw new Error('Silakan login untuk melihat arsip.');
    const {data:base,error:queryError}=await db.from('digest_editions').select('*').eq('user_id',auth.user.id).order('edition_date',{ascending:false}).limit(100);
    if(queryError) throw queryError;
    const ids=(base??[]).map((item:any)=>item.id);
    const {data:categories,error:categoryError}=ids.length?await db.from('digest_categories').select('*').in('edition_id',ids).order('sort_order'):{data:[],error:null};
    if(categoryError) throw categoryError;
    const {data:topics,error:topicError}=ids.length?await db.from('digest_topics').select('*').in('edition_id',ids).order('sort_order'):{data:[],error:null};
    if(topicError) throw topicError;
    const hydrated=(base??[]).map((edition:any)=>({...edition,digest_categories:(categories??[]).filter((category:any)=>category.edition_id===edition.id).map((category:any)=>({...category,digest_topics:(topics??[]).filter((topic:any)=>topic.category_id===category.id)}))}));
    if(active) setEditions(hydrated);
  })().catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Gagal memuat arsip.');}).finally(()=>{if(active)setLoading(false);}); return()=>{active=false;};},[]);
  const filtered=useMemo(()=>editions.filter(e=>(status==='all'||e.status===status)&&(`${e.title} ${e.edition_date} ${(e.digest_categories??[]).map((c:any)=>c.name).join(' ')}`).toLowerCase().includes(query.toLowerCase())),[editions,query,status]);
  async function downloadEdition(edition:any) {
    const {data:topics,error:topicError}=await db.from('digest_topics').select('*').eq('edition_id',edition.id).order('sort_order');
    if(topicError){setError(topicError.message);return;}
    const {data:links,error:linkError}=await db.from('digest_topic_sources').select('topic_id,article_id,digest_articles!digest_topic_sources_article_owner_fk(*)').in('topic_id',(topics??[]).map((t:any)=>t.id));
    if(linkError){setError(linkError.message);return;}
    const payload={edition,categories:(edition.digest_categories??[]).map((category:any)=>({...category,topics:(topics??[]).filter((t:any)=>t.category_id===category.id).map((topic:any)=>({...topic,sources:(links??[]).filter((l:any)=>l.topic_id===topic.id).map((l:any)=>l.digest_articles)}))}))};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob); const anchor=document.createElement('a'); anchor.href=url; anchor.download=`daily-digest-${edition.edition_date}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  return <main className="min-h-screen bg-background text-foreground"><div className="min-h-screen lg:flex"><AppSidebar/><div className="app-main min-w-0 flex-1"><div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Daily Executive Digest</p><h1 className="mt-1 text-3xl font-bold">Digest Data</h1><p className="mt-2 text-sm text-muted-foreground">Arsip historis, pencarian, filter, dan unduhan edisi Digest.</p></div><a href="/digest-builder" className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Buka Digest Builder</a></header>
    <section className="rounded-xl border bg-card p-4"><div className="grid gap-2 md:grid-cols-[1fr_220px]"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari judul, tanggal, atau kategori…" className="h-10 w-full rounded-md border bg-background pl-9 pr-3 text-sm"/></div><select value={status} onChange={e=>setStatus(e.target.value)} className="h-10 rounded-md border bg-background px-3 text-sm"><option value="all">Semua status</option><option value="draft">Draft</option><option value="confirmed">Confirmed</option><option value="ready">Ready</option><option value="published">Published</option><option value="archived">Archived</option></select></div></section>
    {loading?<p className="py-10 text-center text-sm text-muted-foreground">Memuat arsip…</p>:filtered.length===0?<div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Belum ada edisi yang cocok dengan pencarian.</div>:<section className="space-y-3">{filtered.map(edition=><article key={edition.id} className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-muted-foreground">{edition.edition_date} · {edition.status}</p><h2 className="mt-1 font-semibold">{edition.title}</h2><p className="mt-1 text-xs text-muted-foreground">{(edition.digest_categories??[]).length} kategori · {(edition.digest_categories??[]).reduce((n:number,c:any)=>n+(c.digest_topics??[]).length,0)} topik · Mode {edition.workflow_mode}</p></div><Button size="sm" variant="outline" onClick={()=>void downloadEdition(edition)}><Download size={14} className="mr-2"/>Unduh JSON</Button></div><div className="mt-3 flex flex-wrap gap-2">{(edition.digest_categories??[]).sort((a:any,b:any)=>a.sort_order-b.sort_order).map((category:any)=><span key={category.id} className="rounded-full border px-2 py-1 text-xs">{category.name}</span>)}</div></article>)}</section>}
    {error&&<div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
  </div></div></div></main>;
}
