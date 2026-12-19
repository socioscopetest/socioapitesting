import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchDigestGoogleNewsSnapshot } from './google-news.functions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { RefreshCw, ExternalLink, Newspaper, CheckSquare } from 'lucide-react';

type Feed='indonesia'|'dunia'|'bisnis';
type Snapshot={id:string;feed_key:Feed;fetched_at:string;total_cards:number;total_articles:number;status:string;extraction_metadata:Record<string,any>};
type Card={id:string;card_order:number;native_label:string|null;more_coverage_url:string|null;articles:Article[]};
type Article={id:string;position:number;article_role:'lead'|'related';title:string;google_news_url:string;publisher:string|null;published_at:string|null;image_url:string|null;imported_article_id:string|null};
const db=supabase as any;
const feedLabels:Record<Feed,string>={indonesia:'Indonesia',dunia:'Dunia',bisnis:'Bisnis'};

export function GoogleNewsNativeCards({editionId,onImported}:{editionId:string;onImported:(message:string)=>void}) {
  const [feed,setFeed]=useState<Feed>('indonesia');
  const [snapshots,setSnapshots]=useState<Snapshot[]>([]);
  const [snapshotId,setSnapshotId]=useState('');
  const [cards,setCards]=useState<Card[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const snapshot=snapshots.find(item=>item.id===snapshotId);
  const articles=useMemo(()=>cards.flatMap(card=>card.articles),[cards]);

  async function load(feedKey:Feed=feed) {
    const {data,error}=await db.from('digest_google_news_snapshots').select('*').eq('edition_id',editionId).eq('feed_key',feedKey).order('fetched_at',{ascending:false}).limit(20);
    if(error) throw error;
    const rows=(data??[]) as Snapshot[]; setSnapshots(rows);
    const latest=rows[0]; setSnapshotId(latest?.id??'');
    if(!latest){setCards([]);setSelected([]);return;}
    const [{data:cardRows,error:cardError},{data:articleRows,error:articleError}]=await Promise.all([
      db.from('digest_google_news_cards').select('*').eq('snapshot_id',latest.id).order('card_order'),
      db.from('digest_google_news_articles').select('*').eq('snapshot_id',latest.id).order('position'),
    ]);
    if(cardError) throw cardError;if(articleError) throw articleError;
    const mapped=(cardRows??[]).map((card:any)=>({...card,articles:(articleRows??[]).filter((a:any)=>a.card_id===card.id)}));
    setCards(mapped);setSelected([]);
  }
  useEffect(()=>{void load(feed).catch(cause=>setError(cause instanceof Error?cause.message:'Gagal memuat snapshot.'));},[editionId,feed]);

  async function capture() {
    if(feed!=='indonesia'){setError('Feed Dunia dan Bisnis belum diaktifkan.');return;}
    if(!window.confirm('Ambil feed Google News Indonesia secara live menggunakan Decodo Web Data API? Penggunaan kuota Decodo mungkin dikenakan biaya sesuai paket akun.')) return;
    setBusy(true);setError('');setNotice('');
    try {
      const result=await fetchDigestGoogleNewsSnapshot({data:{editionId,feed,confirmCredits:true}});
      await load(feed);
      setNotice(`Snapshot ${feedLabels[feed]} tersimpan melalui Decodo Web Data API: ${result.cardCount} kartu dan ${result.articleCount} sumber.`);
    } catch(cause){setError(cause instanceof Error?cause.message:'Gagal mengambil Google News.');}
    finally{setBusy(false);}
  }
  function toggle(id:string,checked:boolean){setSelected(current=>checked?[...new Set([...current,id])]:current.filter(value=>value!==id));}
  function toggleCard(card:Card,checked:boolean){const ids=card.articles.map(article=>article.id);setSelected(current=>checked?[...new Set([...current,...ids])]:current.filter(id=>!ids.includes(id)));}
  async function importSelected() {
    if(!selected.length) return;
    setBusy(true);setError('');
    try {
      const {data:auth}=await supabase.auth.getUser();if(!auth.user)throw new Error('Sesi login tidak ditemukan.');
      let imported=0;
      for(const id of selected){
        const article=articles.find(item=>item.id===id);if(!article)continue;
        const url=new URL(article.google_news_url);
        const domain=url.hostname.replace(/^www\./,'').toLowerCase();
        const dedupeKey='google-news:'+article.google_news_url;
        const {data:existing,error:findError}=await db.from('digest_articles').select('id').eq('user_id',auth.user.id).eq('dedupe_key',dedupeKey).maybeSingle();
        if(findError)throw findError;
        let articleId=existing?.id as string|undefined;
        if(!articleId){
          const {data:created,error:createError}=await db.from('digest_articles').insert({
            user_id:auth.user.id,source_type:'google_news',title:article.title,article_url:article.google_news_url,
            publisher:article.publisher,domain,published_at:article.published_at,image_url:article.image_url,
            body_text:'',credibility_tier:'unverified',dedupe_key:dedupeKey,
            raw_payload:{provider:'google_news',feed,snapshot_id:snapshotId,card_id:cards.find(card=>card.articles.some(item=>item.id===id))?.id,google_news_article_id:id,role:article.article_role},
          }).select('id').single();
          if(createError)throw createError;articleId=created.id;
        }
        const {error:updateError}=await db.from('digest_google_news_articles').update({imported_article_id:articleId}).eq('id',id);
        if(updateError)throw updateError;
        imported++;
      }
      setNotice(`${imported} sumber ditambahkan ke Article Pool. Sumber yang sudah ada digunakan kembali.`);
      setSelected([]);
      onImported(`${imported} sumber Google News berhasil dimasukkan ke Article Pool.`);
    }catch(cause){setError(cause instanceof Error?cause.message:'Gagal mengimpor sumber terpilih.');}
    finally{setBusy(false);}
  }
  const selectedCount=selected.length;
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Google News — Kartu Topik Asli</h2><p className="mt-1 text-sm text-muted-foreground">Pilih sumber dari struktur kartu Google News. SocioScope tidak membuat pengelompokan ulang.</p></div><Button onClick={()=>void capture()} disabled={busy}><RefreshCw size={15} className="mr-2"/>{busy?'Memproses…':'Ambil Berita Live'}</Button></div>
    <div className="flex flex-wrap gap-2">{(['indonesia','dunia','bisnis'] as Feed[]).map(key=><Button key={key} size="sm" variant={feed===key?'default':'outline'} disabled={key!=='indonesia'} onClick={()=>setFeed(key)}>{key==='indonesia'?'Indonesia':feedLabels[key]+' (segera)'}</Button>)}</div>
    {error&&<div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
    {notice&&<div className="rounded-md border border-emerald-500/30 p-3 text-sm">{notice}</div>}
    {snapshot&&<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Snapshot {new Date(snapshot.fetched_at).toLocaleString('id-ID')} · {snapshot.total_cards} kartu · {snapshot.total_articles} sumber</span><Badge variant="outline">{snapshot.status}</Badge></div>}
    {!cards.length?<div className="rounded-lg border border-dashed p-8 text-center"><Newspaper className="mx-auto mb-2 text-muted-foreground"/><p className="font-medium">Belum ada snapshot {feedLabels[feed]}</p><p className="mt-1 text-sm text-muted-foreground">Klik Ambil Berita Live untuk mengambil kartu yang sedang ditampilkan Google News.</p></div>:
      <div className="space-y-3">{cards.map(card=><article key={card.id} className="rounded-xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Badge>{'Kartu '+card.card_order}</Badge>{card.native_label&&<span className="text-sm font-medium">{card.native_label}</span>}</div><Button size="sm" variant="outline" onClick={()=>toggleCard(card,card.articles.some(a=>!selected.includes(a.id)))}><CheckSquare size={14} className="mr-1"/>Pilih semua / batalkan</Button></div>
        <div className="mt-3 space-y-3">{card.articles.map(article=><div key={article.id} className="flex gap-3 border-t pt-3">
          <Checkbox checked={selected.includes(article.id)} onCheckedChange={value=>toggle(article.id,value===true)}/>
          {article.image_url&&<img src={article.image_url} alt="" className="h-16 w-24 rounded object-cover"/>}
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Badge variant={article.article_role==='lead'?'default':'secondary'}>{article.article_role==='lead'?'Berita utama':'Terkait'}</Badge>{article.publisher&&<span className="text-xs text-muted-foreground">{article.publisher}</span>}</div><p className="mt-1 text-sm font-medium">{article.title}</p><p className="mt-1 text-xs text-muted-foreground">{article.published_at?new Date(article.published_at).toLocaleString('id-ID'):'Tanggal tidak tersedia'}</p></div>
          <a href={article.google_news_url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground" aria-label="Buka sumber"><ExternalLink size={16}/></a>
        </div>)}</div>
        {card.more_coverage_url&&<a href={card.more_coverage_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-xs text-primary hover:underline">Lihat liputan lainnya di Google News <ExternalLink size={12} className="ml-1"/></a>}
      </article>)}</div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-muted-foreground">{selectedCount} sumber dipilih</p><Button onClick={()=>void importSelected()} disabled={busy||!selectedCount}>Masukkan pilihan ke Article Pool</Button></div>
  </section>;
}
