import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { supabase } from '@/integrations/supabase/client';
import { loadKolCandidates, loadKolFilters, saveKolFilter } from '@/features/monitoring/kol.functions';
import type { KolFilter, KolPlatform } from '@/features/monitoring/kol-evaluation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { ArrowLeft, Download, Loader2, RefreshCw, Search, SlidersHorizontal, ExternalLink, Users } from 'lucide-react';

const platforms: Array<{id:KolPlatform;label:string}> = [
  {id:'instagram',label:'Instagram'},{id:'tiktok',label:'TikTok'},{id:'twitter',label:'X / Twitter'},{id:'threads',label:'Threads'},{id:'youtube',label:'YouTube'},
];
const statuses = [
  {id:'KANDIDAT_KOL',label:'Kandidat KOL'},
  {id:'MICRO_NICHE_KOL',label:'Micro / Niche KOL'},
  {id:'AKUN_BESAR',label:'Akun Besar'},
  {id:'ENGAGEMENT_RENDAH',label:'Engagement Rendah'},
  {id:'PERLU_VERIFIKASI',label:'Perlu Verifikasi'},
  {id:'TIDAK_MEMENUHI',label:'Tidak Memenuhi'},
] as const;
const excludedTypes = ['Artis','Komika','Musisi','Aktor dan aktris','Akun hiburan','Akun jual beli','Akun spam','Akun pengunggah ulang tanpa komentar orisinal'];
const defaultFilter = ():KolFilter => ({min_followers:10000,min_avg_likes:100,min_avg_comments:10,min_views:1000,min_engagement_rate:2,min_posts:20,active_within_days:30,require_original_content:false,excluded_account_types:excludedTypes});
const defaultFilters = ():Record<KolPlatform,KolFilter> => ({instagram:defaultFilter(),tiktok:defaultFilter(),twitter:defaultFilter(),threads:defaultFilter(),youtube:defaultFilter()});
const numberLabel = (value:unknown) => typeof value==='number'&&Number.isFinite(value) ? new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(value) : 'Data belum tersedia';
const textValue = (value:unknown) => typeof value==='string'&&value.trim() ? value : '—';
const safeUrl = (value:unknown) => typeof value==='string'&&/^https?:\\/\\//i.test(value) ? value : null;
const statusLabel = (value:unknown) => statuses.find(item=>item.id===value)?.label ?? 'Perlu Verifikasi';

export const Route = createFileRoute('/kol-database')({
  head:()=>({meta:[{title:'Database Kandidat KOL | SocioScope'},{name:'description',content:'Kelola kandidat KOL lintas platform berdasarkan data SocioAPI yang tersimpan.'}]}),
  component:KolDatabasePage,
});

function KolDatabasePage(){
  const [userId,setUserId]=useState<string|null>(null);
  const [authLoading,setAuthLoading]=useState(true);
  const [authOpen,setAuthOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [candidates,setCandidates]=useState<Record<string,unknown>[]>([]);
  const [filters,setFilters]=useState<Record<KolPlatform,KolFilter>>(defaultFilters);
  const [platform,setPlatform]=useState<KolPlatform>('instagram');
  const [platformFilter,setPlatformFilter]=useState('all');
  const [statusFilter,setStatusFilter]=useState('all');
  const [search,setSearch]=useState('');
  const [showFilters,setShowFilters]=useState(false);

  useEffect(()=>{
    let active=true;
    supabase.auth.getSession().then(({data})=>{if(active){setUserId(data.session?.user.id??null);setAuthLoading(false);}}).catch(()=>{if(active)setAuthLoading(false);});
    const {data}=supabase.auth.onAuthStateChange((_event,session)=>setUserId(session?.user.id??null));
    return ()=>{active=false;data.subscription.unsubscribe();};
  },[]);

  const refresh = useCallback(async()=>{
    setLoading(true);
    try{
      const [filterResult,candidateResult]=await Promise.all([loadKolFilters(),loadKolCandidates()]);
      setFilters(current=>{
        const next={...current};
        for(const row of filterResult.filters){
          const key=row.platform as KolPlatform;
          if(platforms.some(item=>item.id===key)) next[key]={
            min_followers:row.min_followers,min_avg_likes:row.min_avg_likes,min_avg_comments:row.min_avg_comments,
            min_views:row.min_views,min_engagement_rate:Number(row.min_engagement_rate),min_posts:row.min_posts,
            active_within_days:row.active_within_days,require_original_content:row.require_original_content,
            excluded_account_types:Array.isArray(row.excluded_account_types)?row.excluded_account_types.filter((v):v is string=>typeof v==='string'):[],
          };
        }
        return next;
      });
      setCandidates(candidateResult.candidates as unknown as Record<string,unknown>[]);
    }catch(error){toast.error(error instanceof Error?error.message:'Database Kandidat KOL gagal disinkronkan.');}
    finally{setLoading(false);}
  },[]);

  useEffect(()=>{if(userId)void refresh();},[userId,refresh]);

  const visibleCandidates=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return candidates.filter(candidate=>{
      const matchesPlatform=platformFilter==='all'||candidate['platform']===platformFilter;
      const matchesStatus=statusFilter==='all'||candidate['qualification_status']===statusFilter;
      const haystack=[candidate['username'],candidate['display_name'],candidate['account_key'],candidate['platform']].map(value=>String(value??'')).join(' ').toLowerCase();
      return matchesPlatform&&matchesStatus&&(!q||haystack.includes(q));
    });
  },[candidates,platformFilter,statusFilter,search]);

  const counts=useMemo(()=>statuses.reduce<Record<string,number>>((result,status)=>{
    result[status.id]=candidates.filter(candidate=>candidate['qualification_status']===status.id).length;
    return result;
  },{}),[candidates]);

  function updateFilter(field:keyof KolFilter,value:number|boolean|string[]){
    setFilters(current=>({...current,[platform]:{...current[platform],[field]:value}}));
  }

  async function persistFilter(){
    setSaving(true);
    try{
      await saveKolFilter({data:{platform,filter:filters[platform]}});
      toast.success('Kriteria '+platforms.find(item=>item.id===platform)?.label+' berhasil disimpan.');
    }catch(error){toast.error(error instanceof Error?error.message:'Kriteria KOL gagal disimpan.');}
    finally{setSaving(false);}
  }

  function exportCsv(){
    const columns=['platform','username','display_name','profile_url','followers','avg_likes','avg_comments','views','engagement_rate','post_count','last_active_at','qualification_status','passed','missing_metrics','reasons'];
    const quote=(value:unknown)=>'"'+String(Array.isArray(value)?value.join('; '):value??'').replaceAll('"','""')+'"';
    const rows=[columns.join(','),...visibleCandidates.map(candidate=>columns.map(column=>quote(candidate[column])).join(','))];
    const blob=new Blob(['\\uFEFF'+rows.join('\\r\\n')],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement('a');anchor.href=url;anchor.download='database-kandidat-kol.csv';anchor.click();URL.revokeObjectURL(url);
  }

  if(authLoading)return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin"/></div>;
  if(!userId)return <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center"><h1 className="text-2xl font-bold">Database Kandidat KOL</h1><p className="mt-2 text-sm text-muted-foreground">Masuk untuk melihat dan mengelola database kandidat Anda.</p><Button className="mt-5" onClick={()=>setAuthOpen(true)}>Masuk</Button><AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={userId}/></div>;

  return <div className="min-h-screen"><AppSidebar/><div className="app-main">
    <header className="topbar"><div className="flex items-center gap-2 text-xs"><Link to="/custom-tools" className="text-muted-foreground hover:text-foreground">Custom Tools</Link><span>/</span><span className="font-semibold">Database Kandidat KOL</span></div><div className="flex flex-wrap items-center gap-2"><Button asChild variant="outline" size="sm"><Link to="/custom-tools-research">Riset Media Sosial</Link></Button><Button asChild variant="outline" size="sm"><Link to="/custom-tools-research">Pengaturan Isu & Pengecualian</Link></Button></div></header>
    <main className="dashboard mx-auto w-full max-w-7xl px-5 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Custom Tools · SocioAPI</p><h1 className="mt-2 text-3xl font-extrabold">Database Kandidat KOL</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Satu tempat untuk mengelola profil kandidat dari Instagram, TikTok, X, Threads, dan YouTube. Semua angka dan status berasal dari data SocioAPI yang tersimpan.</p></div><div className="flex gap-2"><Button variant="outline" onClick={()=>void refresh()} disabled={loading}>{loading?<Loader2 className="animate-spin"/>:<RefreshCw size={15}/>}Sinkronkan</Button><Button onClick={exportCsv} disabled={!visibleCandidates.length}><Download size={15}/>Ekspor CSV</Button></div></div>

      <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="kpi-card"><span className="text-xs text-muted-foreground">Total kandidat tersimpan</span><div className="kpi-number">{candidates.length.toLocaleString('id-ID')}</div></div>
        <div className="kpi-card"><span className="text-xs text-muted-foreground">Kandidat lolos kualifikasi</span><div className="kpi-number">{candidates.filter(item=>item['passed']===true).length.toLocaleString('id-ID')}</div></div>
        <div className="kpi-card"><span className="text-xs text-muted-foreground">Perlu verifikasi</span><div className="kpi-number">{(counts['PERLU_VERIFIKASI']??0).toLocaleString('id-ID')}</div></div>
      </section>

      <section className="mt-5 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-bold">Kriteria kualifikasi KOL</h2><p className="mt-1 text-xs text-muted-foreground">Kriteria disimpan per pengguna dan platform. Perubahan di sini digunakan pada pencarian profil berikutnya.</p></div><Button variant="outline" size="sm" onClick={()=>setShowFilters(value=>!value)}><SlidersHorizontal size={14}/>{showFilters?'Tutup kriteria':'Atur kriteria'}</Button></div>
        {showFilters&&<div className="mt-4 space-y-4">
          <div className="max-w-xs"><label className="text-xs font-medium">Platform kriteria</label><select value={platform} onChange={event=>setPlatform(event.target.value as KolPlatform)} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm">{platforms.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([{key:'min_followers',label:'Minimum followers'},{key:'min_avg_likes',label:'Rata-rata likes minimum'},{key:'min_avg_comments',label:'Rata-rata komentar minimum'},{key:'min_views',label:'Minimum views'},{key:'min_engagement_rate',label:'Engagement rate minimum (%)'},{key:'min_posts',label:'Jumlah konten minimum'},{key:'active_within_days',label:'Aktif dalam (hari)'}] as const).map(field=><label key={field.key} className="text-xs font-medium">{field.label}<Input type="number" min="0" step={field.key==='min_engagement_rate'?'0.1':'1'} value={filters[platform][field.key]} onChange={event=>updateFilter(field.key,Math.max(0,Number(event.target.value)||0))} className="mt-1 h-9"/></label>)}
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={filters[platform].require_original_content} onChange={event=>updateFilter('require_original_content',event.target.checked)}/>Wajibkan indikator konten orisinal bila tersedia</label>
          <div><p className="text-xs font-semibold">Jenis akun yang dikecualikan</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{excludedTypes.map(item=><label key={item} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={filters[platform].excluded_account_types.includes(item)} onChange={event=>updateFilter('excluded_account_types',event.target.checked?[...filters[platform].excluded_account_types,item]:filters[platform].excluded_account_types.filter(value=>value!==item))}/>{item}</label>)}</div></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-[11px] text-muted-foreground">Metrik yang tidak dikirim SocioAPI tetap ditandai belum tersedia dan tidak dianggap nol. Views menjadi kriteria untuk TikTok dan YouTube.</p><Button size="sm" onClick={()=>void persistFilter()} disabled={saving}>{saving?<Loader2 className="animate-spin"/>:null}Simpan kriteria</Button></div>
        </div>}
      </section>

      <section className="mt-5 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Daftar kandidat</h2><p className="mt-1 text-xs text-muted-foreground">{visibleCandidates.length} dari {candidates.length} akun tersimpan · data diperbarui dari Supabase.</p></div><div className="flex flex-wrap gap-2"><div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><Input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Cari username / nama akun" className="w-60 pl-8"/></div><select value={platformFilter} onChange={event=>setPlatformFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs"><option value="all">Semua platform</option>{platforms.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select><select value={statusFilter} onChange={event=>setStatusFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs"><option value="all">Semua status</option>{statuses.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></div></div>
        <div className="mt-4 flex flex-wrap gap-2">{statuses.map(status=><span key={status.id} className="rounded-full border border-border px-3 py-1 text-[10px]">{status.label}: <strong>{counts[status.id]??0}</strong></span>)}</div>
        <div className="mt-4 overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[1100px] text-left text-xs">
          <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-3">Profil</th><th className="px-3 py-3">Platform</th><th className="px-3 py-3 text-right">Followers</th><th className="px-3 py-3 text-right">Avg. Likes</th><th className="px-3 py-3 text-right">Avg. Komentar</th><th className="px-3 py-3 text-right">Views</th><th className="px-3 py-3 text-right">Engagement Rate</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Alasan / Data belum tersedia</th></tr></thead>
          <tbody className="divide-y divide-border">{visibleCandidates.map((candidate,index)=>{
            const profile=safeUrl(candidate['profile_url']);
            const reasons=Array.isArray(candidate['reasons'])?candidate['reasons'].filter((value):value is string=>typeof value==='string'):[];
            const missing=Array.isArray(candidate['missing_metrics'])?candidate['missing_metrics'].map(String):[];
            const name=textValue(candidate['display_name']??candidate['username']??candidate['account_key']);
            const username=textValue(candidate['username']);
            return <tr key={String(candidate['id']??index)} className="align-top hover:bg-muted/30">
              <td className="px-3 py-3"><div className="flex items-center gap-2">{safeUrl(candidate['avatar_url'])?<img src={String(candidate['avatar_url'])} alt="" className="h-9 w-9 rounded-full object-cover"/>:<div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><Users size={15}/></div>}<div><div className="font-semibold">{name}</div><div className="text-[10px] text-muted-foreground">@{username}</div>{profile&&<a href={profile} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] text-primary">Buka profil <ExternalLink size={10}/></a>}</div></div></td>
              <td className="px-3 py-3">{platforms.find(item=>item.id===candidate['platform'])?.label??textValue(candidate['platform'])}</td>
              <td className="px-3 py-3 text-right tabular-nums">{numberLabel(candidate['followers'])}</td><td className="px-3 py-3 text-right tabular-nums">{numberLabel(candidate['avg_likes'])}</td><td className="px-3 py-3 text-right tabular-nums">{numberLabel(candidate['avg_comments'])}</td><td className="px-3 py-3 text-right tabular-nums">{numberLabel(candidate['views'])}</td><td className="px-3 py-3 text-right tabular-nums">{typeof candidate['engagement_rate']==='number'?candidate['engagement_rate'].toFixed(2)+'%':'Data belum tersedia'}</td>
              <td className="px-3 py-3"><span className="inline-flex rounded-full border border-border px-2 py-1 text-[10px] font-semibold">{statusLabel(candidate['qualification_status'])}</span></td>
              <td className="max-w-[320px] px-3 py-3"><ul className="space-y-1 text-[10px] text-muted-foreground">{reasons.slice(0,4).map((reason,i)=><li key={i}>• {reason}</li>)}</ul>{missing.length>0&&<p className="mt-2 text-[10px] font-medium text-amber-700">Belum tersedia: {missing.join(', ')}</p>}</td>
            </tr>;
          })}</tbody>
        </table></div>
        {!visibleCandidates.length&&<div className="py-12 text-center"><Users size={28} className="mx-auto text-muted-foreground"/><p className="mt-3 text-sm font-semibold">{candidates.length?'Tidak ada kandidat sesuai filter.':'Belum ada kandidat tersimpan.'}</p><p className="mt-1 text-xs text-muted-foreground">{candidates.length?'Ubah filter platform, status, atau kata kunci.':'Jalankan Pencarian Profil di Riset Media Sosial. Kandidat yang ditemukan akan dievaluasi dan disimpan otomatis.'}</p><Button asChild variant="outline" size="sm" className="mt-4"><Link to="/custom-tools-research"><ArrowLeft size={13}/>Buka Riset Media Sosial</Link></Button></div>}
      </section>
      <p className="mt-4 text-[11px] text-muted-foreground">Catatan: akun dengan metrik yang tidak dikirim oleh SocioAPI tidak dianggap memiliki nilai nol. Status Perlu Verifikasi digunakan saat bukti belum cukup untuk menyimpulkan kelayakan.</p>
    </main>
  </div></div>;
}
