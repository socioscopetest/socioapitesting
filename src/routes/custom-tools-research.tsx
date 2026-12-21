import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { AuthDialog } from '@/features/auth/auth-dialog';
import type { Json } from '@/integrations/supabase/types';
import { researchClient } from '@/features/monitoring/research-database';
import { supabase } from '@/integrations/supabase/client';
import { searchSocioAPI, getSocioAPIPostDetail } from '@/features/monitoring/search.functions';
import { analyzePublicResearchSources } from '@/features/monitoring/public-research-ai.functions';
import { evaluateAndSaveKolCandidates, loadKolFilters, saveKolFilter } from '@/features/monitoring/kol.functions';
import type { KolFilter, KolPlatform } from '@/features/monitoring/kol-evaluation';
import { asRecord, getItems, display, metric, dateWIB } from '@/features/monitoring/data';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { ArrowLeft, Search, Loader2, Upload, UserRound, FileText, Hash, ListFilter, ExternalLink, Sparkles, Eye, Trash2, Download, Pencil } from 'lucide-react';

type Platform = 'instagram' | 'tiktok' | 'twitter' | 'threads' | 'youtube';
type Method = 'profile' | 'posts' | 'hashtag' | 'issue' | 'import';
type Result = { platform: Platform; method: Method; http_status: number; items: Record<string, unknown>[]; source_id: string | null; credits: number | null; message: string };
const platformOptions: Array<{ id: Platform; label: string }> = [
  { id: 'instagram', label: 'Instagram' }, { id: 'tiktok', label: 'TikTok' }, { id: 'twitter', label: 'X / Twitter' }, { id: 'threads', label: 'Threads' }, { id: 'youtube', label: 'YouTube' },
];
const exclusionOptions = ['Artis','Komika','Musisi','Aktor dan aktris','Akun hiburan','Akun jual beli','Akun spam','Akun pengunggah ulang tanpa komentar orisinal'];
const kolPlatforms: KolPlatform[] = ['instagram','tiktok','twitter','threads','youtube'];
const defaultKolFilter = (): KolFilter => ({ min_followers:10000,min_avg_likes:100,min_avg_comments:10,min_views:1000,min_engagement_rate:2,min_posts:20,active_within_days:30,require_original_content:false,excluded_account_types:exclusionOptions });
const issueOptions = ['Pemerintahan','Politik','Ekonomi','APBN','Pajak','Makan Bergizi Gratis','Danantara','IKN','DPR','BUMN','Pendidikan','Kesehatan','Ketenagakerjaan','Korupsi','Penegakan hukum','Demokrasi','Lingkungan','Pertambangan','Bencana','Kebijakan publik','Ketimpangan sosial','Infrastruktur','Lainnya'];
const methodOptions: Array<{ id: Method; label: string; description: string }> = [
  { id: 'profile', label: 'Pencarian Profil', description: 'Username, nama akun, URL profil, atau daftar username.' },
  { id: 'posts', label: 'Pencarian Unggahan', description: 'Kata kunci, frasa, atau URL unggahan bila endpoint mendukung.' },
  { id: 'hashtag', label: 'Pencarian Hashtag', description: 'Cari hashtag melalui pencarian keyword. Bukan endpoint hashtag khusus.' },
  { id: 'issue', label: 'Pencarian Isu', description: 'Pilih isu dan jalankan pencarian unggahan terkait.' },
  { id: 'import', label: 'Impor Daftar Akun', description: 'Unggah daftar username dari CSV atau teks berformat CSV.' },
];
const methodIcon = (method: Method) => method === 'profile' ? UserRound : method === 'posts' ? FileText : method === 'hashtag' ? Hash : method === 'issue' ? ListFilter : Upload;
const safeUrl = (value: unknown) => typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null;
const getText = (item: Record<string, unknown>) => [item['text'],item['post'],item['caption'],item['title'],item['description'],item['content']].find(value => typeof value === 'string') as string | undefined;

export const Route = createFileRoute('/custom-tools-research')({
  head: () => ({ meta: [{ title: 'Riset Media Sosial — Custom Tools | SocioScope' }, { name: 'description', content: 'Pencarian dan riset konten media sosial publik melalui SocioAPI.' }] }),
  component: CustomToolsResearchPage,
});

function CustomToolsResearchPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [method, setMethod] = useState<Method>('profile');
  const [platforms, setPlatforms] = useState<Platform[]>(['instagram']);
  const [query, setQuery] = useState('');
  const [issue, setIssue] = useState('Pemerintahan');
  const [accountFile, setAccountFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [excluded, setExcluded] = useState<string[]>(exclusionOptions);
  const [customIssues, setCustomIssues] = useState<string[]>(issueOptions);
  const [newIssue, setNewIssue] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [analysisRows, setAnalysisRows] = useState<Record<string, unknown>[]>([]);
  const [tableSearch, setTableSearch] = useState('');
  const [tablePlatform, setTablePlatform] = useState('all');
  const [tableMethod, setTableMethod] = useState('all');
  const [tableSort, setTableSort] = useState('followers');
  const [tableSortDirection, setTableSortDirection] = useState<'asc'|'desc'>('desc');
  const [detailItem, setDetailItem] = useState<Record<string, unknown> | null>(null);
  const [analysisSearch, setAnalysisSearch] = useState('');
  const [analysisCategoryFilter, setAnalysisCategoryFilter] = useState('all');
  const [analysisSort, setAnalysisSort] = useState('published_at');
  const [analysisSortDirection, setAnalysisSortDirection] = useState<'asc'|'desc'>('desc');
  const [kolFilters, setKolFilters] = useState<Record<KolPlatform,KolFilter>>({instagram:defaultKolFilter(),tiktok:defaultKolFilter(),twitter:defaultKolFilter(),threads:defaultKolFilter(),youtube:defaultKolFilter()});

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) { setUserId(data.session?.user.id ?? null); setAuthLoading(false); } }).catch(() => { if (active) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!userId) return;
    void researchClient(supabase).from('custom_tool_research_settings').select('issue_categories,excluded_account_types').eq('user_id',userId).maybeSingle().then(({data,error}) => {
      if (error) { toast.error('Pengaturan riset gagal dimuat.'); return; }
      if (Array.isArray(data?.issue_categories)) setCustomIssues(data.issue_categories.filter((value):value is string=>typeof value==='string'));
      if (Array.isArray(data?.excluded_account_types)) setExcluded(data.excluded_account_types.filter((value):value is string=>typeof value==='string'));
    });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadKolFilters().then((filterResult) => {
      if (!active) return;
      setKolFilters(current => {
        const next={...current};
        for (const row of filterResult.filters) {
          const platform=row.platform as KolPlatform;
          if (kolPlatforms.includes(platform)) next[platform]={min_followers:row.min_followers,min_avg_likes:row.min_avg_likes,min_avg_comments:row.min_avg_comments,min_views:row.min_views,min_engagement_rate:Number(row.min_engagement_rate),min_posts:row.min_posts,active_within_days:row.active_within_days,require_original_content:row.require_original_content,excluded_account_types:Array.isArray(row.excluded_account_types)?row.excluded_account_types.filter((v):v is string=>typeof v==='string'):[]};
        }
        return next;
      });
    }).catch(error=>{if(active)toast.error(error instanceof Error?error.message:'Data kandidat KOL gagal disinkronkan.');});
    return ()=>{active=false;};
  },[userId]);

  async function saveResearchSettings() {
    if (!userId) return;
    const {error}=await researchClient(supabase).from('custom_tool_research_settings').upsert({
      user_id:userId, issue_categories:customIssues, excluded_account_types:excluded, updated_at:new Date().toISOString(),
    },{onConflict:'user_id'});
    if(error) toast.error('Pengaturan gagal disimpan. Terapkan migrasi pengaturan riset terlebih dahulu.');
    else toast.success('Pengaturan isu dan pengecualian berhasil disimpan.');
  }

  const allItems = useMemo<Array<Record<string, unknown> & { __platform: Platform; __method: Method; __source_id: string | null }>>(() => results.flatMap(result => result.items.map(item => ({ ...item, __platform: result.platform, __method: result.method, __source_id: result.source_id }))), [results]);
  const totalCredits = results.reduce((sum, result) => sum + (result.credits ?? 0), 0);
  const visibleItems = useMemo(() => {
    const q=tableSearch.trim().toLowerCase();
    const filtered=allItems.filter(item=>{
      const platformOk=tablePlatform==='all'||item.__platform===tablePlatform;
      const methodOk=tableMethod==='all'||item.__method===tableMethod;
      const haystack=[item['username'],item['user_name'],item['author_username'],item['name'],item['full_name'],getText(item),item['hashtag']].map(v=>String(v??'')).join(' ').toLowerCase();
      return platformOk&&methodOk&&(!q||haystack.includes(q));
    });
    const value=(item:typeof allItems[number])=>{
      const n=Number(item[tableSort]??item['follower_count']??item['followers']??0);
      if(tableSort==='username')return String(item['username']??item['user_name']??item['name']??'').toLowerCase();
      if(tableSort==='platform')return item.__platform;
      return Number.isFinite(n)?n:0;
    };
    return filtered.sort((a,b)=>{const av=value(a),bv=value(b);const cmp=typeof av==='string'&&typeof bv==='string'?av.localeCompare(bv):Number(av)-Number(bv);return tableSortDirection==='asc'?cmp:-cmp;});
  },[allItems,tableSearch,tablePlatform,tableMethod,tableSort,tableSortDirection]);
  const visibleAnalyses = useMemo(() => {
    const q=analysisSearch.trim().toLowerCase();
    return [...analysisRows].filter(row=>{
      const category=String(row['manual_category']??row['category']??'');
      const haystack=[row['topic'],row['summary'],row['reason'],row['platform'],row['supporting_excerpt'],category].map(v=>String(v??'')).join(' ').toLowerCase();
      return (!q||haystack.includes(q))&&(analysisCategoryFilter==='all'||category===analysisCategoryFilter);
    }).sort((a,b)=>{
      const av=String(a[analysisSort]??'');const bv=String(b[analysisSort]??'');
      const cmp=analysisSort==='confidence'?Number(av)-Number(bv):av.localeCompare(bv);
      return analysisSortDirection==='asc'?cmp:-cmp;
    });
  },[analysisRows,analysisSearch,analysisCategoryFilter,analysisSort,analysisSortDirection]);
  const totalSucceeded = results.filter(result => result.http_status >= 200 && result.http_status < 300).length;
  const categoryDistribution = useMemo(() => analysisRows.reduce<Record<string,number>>((counts,row) => { const value=String(row['manual_category']??row['category']??'PERLU VERIFIKASI'); counts[value]=(counts[value]??0)+1; return counts; },{}),[analysisRows]);
  const formatDistribution = useMemo(() => analysisRows.reduce<Record<string,number>>((counts,row) => { const value=String(row['manual_format']??row['format']??'Lainnya'); counts[value]=(counts[value]??0)+1; return counts; },{}),[analysisRows]);

  const togglePlatform = (platform: Platform) => setPlatforms(current => current.includes(platform) ? current.filter(value => value !== platform) : [...current, platform]);

  async function readAccounts(): Promise<string[]> {
    if (method === 'import') {
      if (!accountFile) throw new Error('Pilih file CSV atau TXT berisi daftar akun terlebih dahulu.');
      if (/\.xlsx?$/i.test(accountFile.name)) throw new Error('File Excel belum dapat diproses pada versi ini. Simpan sebagai CSV UTF-8, lalu unggah kembali.');
      const raw = await accountFile.text();
      return [...new Set(raw.split(/\r?\n/).map(line => {
        const firstCell = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)[0] ?? '';
        return firstCell.trim().replace(/^"|"$/g, '').replace(/^@/, '');
      }).filter(value => value && !/^(username|user_name|akun|profile)$/i.test(value)))].slice(0, 100);
    }
    return [...new Set(query.split(/[\r\n,;]+/).map(value => value.trim()).filter(Boolean))].slice(0, 100);
  }

  async function runAiAnalysis() {
    const sourceSearchIds = [...new Set(results.map(result => result.source_id).filter((id): id is string => Boolean(id)))];
    if (!sourceSearchIds.length) { toast.error('Tidak ada sumber pencarian tersimpan yang dapat dianalisis.'); return; }
    setAiRunning(true);
    try {
      const response = await analyzePublicResearchSources({ data: { sourceSearchIds } });
      setAnalysisRows(response.analyses as unknown as Record<string, unknown>[]);
      toast.success(`Analisis AI selesai untuk ${response.analyzed_count} unggahan.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Analisis AI gagal dijalankan.');
    } finally { setAiRunning(false); }
  }

  async function editAnalysis(row: Record<string,unknown>) {
    if(!userId)return;
    const id=String(row['id']??'');
    if(!id)return;
    const nextSummary=window.prompt('Edit ringkasan analisis berbasis bukti:',String(row['summary']??''));
    if(nextSummary===null)return;
    const {error}=await researchClient(supabase).from('custom_tool_content_analyses').update({summary:nextSummary,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',userId);
    if(error){toast.error('Perubahan analisis gagal disimpan.');return;}
    setAnalysisRows(current=>current.map(item=>String(item['id'])===id?{...item,summary:nextSummary}:item));
    toast.success('Ringkasan analisis diperbarui.');
  }

  async function deleteAnalysis(id: string) {
    if (!userId || !window.confirm('Hapus hasil analisis ini dari database?')) return;
    const {error}=await researchClient(supabase).from('custom_tool_content_analyses').delete().eq('id',id).eq('user_id',userId);
    if(error){toast.error('Hasil analisis gagal dihapus.');return;}
    setAnalysisRows(current=>current.filter(row=>String(row['id'])!==id));
    toast.success('Hasil analisis dihapus.');
  }

  function exportRows(format:'csv'|'xls'|'html'|'md'|'json'|'pdf', rows:Record<string,unknown>[], filename:string) {
    const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))];
    const esc=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const csvCell=(v:unknown)=>'"'+String(v??'').replace(/"/g,'""')+'"';
    if(format==='pdf'){
      const popup=window.open('','_blank');
      if(!popup){toast.error('Izinkan pop-up untuk membuat PDF.');return;}
      popup.document.write('<!doctype html><html><head><title>'+esc(filename)+'</title><style>body{font:12px Arial;padding:24px}h1{font-size:18px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px;text-align:left;vertical-align:top}th{background:#eee}</style></head><body><h1>'+esc(filename)+'</h1><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+keys.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table><script>window.onload=()=>window.print()<\/script></body></html>');
      popup.document.close();return;
    }
    let mime='text/plain;charset=utf-8',body='';
    if(format==='json'){mime='application/json;charset=utf-8';body=JSON.stringify(rows,null,2);}
    else if(format==='csv'){mime='text/csv;charset=utf-8';body=[keys.map(csvCell).join(','),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(','))].join('\r\n');}
    else if(format==='xls'){mime='application/vnd.ms-excel;charset=utf-8';body='<html><meta charset="utf-8"><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+keys.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></html>';}
    else if(format==='html'){mime='text/html;charset=utf-8';body='<!doctype html><meta charset="utf-8"><title>'+esc(filename)+'</title><table border="1"><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+keys.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
    else {body='# '+filename+'\n\n'+rows.map(row=>'## '+String(row['topic']??row['username']??'Data')+'\n'+keys.map(k=>'- **'+k+'**: '+String(row[k]??'')).join('\n')).join('\n\n');}
    const blob=new Blob([body],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename+'.'+format;a.click();URL.revokeObjectURL(url);
  }

  async function updateManualClassification(id: string, field: 'manual_category' | 'manual_format', value: string) {
    if (!userId) return;
    const { error } = await researchClient(supabase).from('custom_tool_content_analyses').update({ ...(field === 'manual_category' ? { manual_category: value || null } : { manual_format: value || null }), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId);
    if (error) { toast.error('Koreksi klasifikasi gagal disimpan. Pastikan migrasi analisis sudah diterapkan.'); return; }
    setAnalysisRows(current => current.map(row => row['id'] === id ? { ...row, [field]: value || null } : row));
    toast.success('Koreksi klasifikasi disimpan.');
  }

  function updateKolFilter(platform:KolPlatform,field:keyof KolFilter,value:number|boolean|string[]) {
    setKolFilters(current=>({...current,[platform]:{...current[platform],[field]:value}}));
  }

  async function persistKolFilter() {
    const selected=platforms.filter((platform):platform is KolPlatform=>kolPlatforms.includes(platform as KolPlatform));
    if(!selected.length){toast.error('Pilih minimal satu platform untuk mengatur kriteria KOL.');return;}
    try {
      for(const platform of selected) await saveKolFilter({data:{platform,filter:kolFilters[platform]}});
      toast.success('Kriteria KOL tersimpan untuk '+selected.map(platform=>platformOptions.find(item=>item.id===platform)?.label).join(', ')+'.');
    } catch(error) { toast.error(error instanceof Error?error.message:'Kriteria KOL gagal disimpan.'); }
  }

  async function runSearch() {
    if (!userId) { setAuthOpen(true); return; }
    if (!platforms.length) { toast.error('Pilih minimal satu platform.'); return; }
    setRunning(true);
    setResults([]);
    const collected: Result[] = [];
    try {
      let inputs: string[] = [];
      if (method === 'profile' || method === 'import') inputs = await readAccounts();
      else if (method === 'issue') inputs = [issue];
      else inputs = [...new Set(query.split(/[\r\n]+/).map(value => value.trim()).filter(Boolean))];
      if (!inputs.length) throw new Error('Masukkan setidaknya satu kata kunci, hashtag, atau username.');
      for (const platform of platforms) await saveKolFilter({data:{platform:platform as KolPlatform,filter:kolFilters[platform as KolPlatform]}});
      const maxCalls = 100;
      let calls = 0;
      for (const platform of platforms) {
        for (const value of inputs) {
          if (calls >= maxCalls) break;
          calls++;
          const profile = method === 'profile' || method === 'import';
          const isUrl = /^https?:\/\//i.test(value);
          let params: Record<string,string>;
          if (profile) {
            let username = value;
            if (isUrl) {
              try { const parsed = new URL(value); username = parsed.pathname.split('/').filter(Boolean).find(part => part.startsWith('@'))?.slice(1) ?? parsed.pathname.split('/').filter(Boolean).at(-1) ?? value; } catch { username = value; }
            }
            const isHandle = /^@/.test(value) || isUrl || !/\s/.test(value);
            params = isHandle
              ? { platform, username: username.replace(/^@/, ''), page: '1', size: '20' }
              : { platform, name: username, page: '1', size: '20' };
          } else if (isUrl) {
            const parsedId = (() => {
              try {
                const url = new URL(value);
                if (platform === 'twitter') return url.pathname.match(/\/status\/(\d+)/)?.[1] ?? null;
                if (platform === 'tiktok') return url.pathname.match(/\/video\/(\d+)/)?.[1] ?? null;
                if (platform === 'instagram') return url.pathname.match(/\/(?:p|reel|tv)\/([^/?]+)/)?.[1] ?? null;
                if (platform === 'threads') return url.pathname.match(/\/post\/([^/?]+)/)?.[1] ?? url.pathname.match(/^\/t\/([^/?]+)/)?.[1] ?? null;
                if (platform === 'youtube') return url.searchParams.get('v') ?? url.pathname.match(/\/(?:shorts|live|embed)\/([^/?]+)/)?.[1] ?? (url.hostname === 'youtu.be' ? url.pathname.slice(1) : null);
              } catch { return null; }
              return null;
            })();
            if (!parsedId) throw new Error(`URL unggahan tidak dapat dikenali untuk platform ${platformOptions.find(item=>item['id']===platform)?.label}.`);
            try {
              const detail = await getSocioAPIPostDetail({ data: { platform, post_id: parsedId } });
              const payload = JSON.parse(detail.payloadJSON) as Record<string, unknown>;
              const items = getItems(payload);
              const billing = asRecord(payload['billing']);
              const charge = billing['credit_used'] ?? billing['credits_used'];
              const persisted = await supabase.from('monitoring_searches').insert({
                user_id:userId, platform, action:'search_post', params_json:{url:value,post_id:parsedId},
                response_json:JSON.parse(JSON.stringify(payload)) as NonNullable<Json>, http_status:detail.http_status,
                credits_used:typeof charge==='number'?charge:null, result_count:detail.http_status>=200&&detail.http_status<300?items.length:0,
              }).select('id').single();
              collected.push({ platform, method, http_status:detail.http_status, items, source_id:persisted.data?.id??null, credits:typeof charge==='number'?charge:null, message:typeof payload['message']==='string'?payload['message']:'Detail unggahan diterima.' });
              setResults([...collected]);
              if(detail.http_status>=200&&detail.http_status<300&&items.length){
                try {
                  const synced=await evaluateAndSaveKolCandidates({data:{platform,sourceSearchId:persisted.data?.id??null,candidates:items}});
                  toast.success(synced.saved_count+' akun dari detail unggahan '+platformOptions.find(x=>x.id===platform)?.label+' dievaluasi dan disinkronkan ke database kandidat KOL.');
                } catch(error) { toast.error(error instanceof Error?error.message:'Evaluasi/sinkronisasi kandidat KOL gagal.'); }
              }
            } catch(error) {
              collected.push({ platform, method, http_status:0, items:[], source_id:null, credits:null, message:error instanceof Error?error.message:'Pengambilan detail unggahan gagal.' });
              setResults([...collected]);
            }
            continue;
          } else {
            const keyword = method === 'hashtag' ? (value.startsWith('#') ? value : '#'+value) : value;
            params = { keyword, event_type: 'post', page: '1' };
          }
          try {
            const response = await searchSocioAPI({ data: { platform, action: profile ? 'search_profile' : 'search_post', params } });
            const payload = JSON.parse(response.payloadJSON) as Record<string, unknown>;
            const items = getItems(payload);
            const billing = asRecord(payload['billing']);
            const charge = billing['credit_used'] ?? billing['credits_used'];
            const result: Result = { platform, method, http_status: response.http_status, items, source_id: response.synced_search_id ?? null, credits: typeof charge === 'number' ? charge : null, message: typeof payload['message'] === 'string' ? payload['message'] : response.http_status >= 200 && response.http_status < 300 ? 'Permintaan berhasil.' : 'Pencarian gagal.' };
            collected.push(result);
            setResults([...collected]);
            if (response.http_status >= 200 && response.http_status < 300 && items.length) {
              try {
                const synced=await evaluateAndSaveKolCandidates({data:{platform,sourceSearchId:response.synced_search_id??null,candidates:items}});
                toast.success(synced.saved_count+' akun/penulis dari '+methodOptions.find(x=>x.id===method)?.label+' '+platformOptions.find(x=>x.id===platform)?.label+' dievaluasi dan disinkronkan ke database kandidat KOL.');
              } catch(error) { toast.error(error instanceof Error?error.message:'Evaluasi/sinkronisasi kandidat KOL gagal.'); }
            }
          } catch (error) {
            collected.push({ platform, method, http_status: 0, items: [], source_id: null, credits: null, message: error instanceof Error ? error.message : 'Pencarian gagal.' });
            setResults([...collected]);
          }
        }
      }
      const success = collected.filter(item => item.http_status >= 200 && item.http_status < 300).length;
      if (success) toast.success(`Pencarian selesai. ${collected.reduce((sum,item)=>sum+item.items.length,0)} hasil diterima.`);
      else toast.error('Tidak ada pencarian yang berhasil. Periksa respons SocioAPI.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Pencarian tidak dapat dijalankan.');
    } finally { setRunning(false); }
  }

  if (authLoading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (!userId) return <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center"><h1 className="text-2xl font-bold">Riset Media Sosial</h1><p className="mt-2 text-sm text-muted-foreground">Masuk untuk menggunakan pencarian SocioAPI.</p><Button className="mt-5" onClick={() => setAuthOpen(true)}>Masuk</Button><AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={userId} /></div>;

  return <div className="min-h-screen"><AppSidebar /><div className="app-main">
    <header className="topbar"><div className="flex items-center gap-2 text-xs"><Link to="/custom-tools" className="text-muted-foreground hover:text-foreground">Custom Tools</Link><span>/</span><span className="font-semibold">Riset Media Sosial</span></div><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" onClick={() => setShowSettings(value => !value)}>Pengaturan isu & pengecualian</Button><Button asChild size="sm"><Link to="/kol-database">Database Kandidat KOL</Link></Button></div></header>
    <main className="dashboard mx-auto w-full max-w-7xl px-5 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">SocioAPI · Riset Media Sosial</p><h1 className="mt-2 text-3xl font-extrabold">Riset & Pemantauan Media Sosial</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Temukan profil dan unggahan publik terkait pemerintahan, kebijakan negara, ekonomi nasional, dan politik Indonesia.</p></div><Link to="/custom-tools" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft size={15}/>Kembali ke Custom Tools</Link></div>
      <section className="mt-7 rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-bold">1. Pilih metode pencarian</h2><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{methodOptions.map(option => { const Icon=methodIcon(option.id); return <button key={option.id} type="button" onClick={() => setMethod(option.id)} className={`rounded-lg border p-3 text-left transition-colors ${method===option.id?'border-primary bg-primary/5':'border-border hover:border-primary/50'}`}><Icon size={18} className="text-primary"/><span className="mt-2 block text-xs font-semibold">{option.label}</span><span className="mt-1 block text-[10px] leading-relaxed text-muted-foreground">{option.description}</span></button>; })}</div>
        <div className="mt-6"><h3 className="text-sm font-semibold">2. Pilih platform</h3><p className="mt-1 text-xs text-muted-foreground">Pilih satu atau beberapa platform untuk pencarian yang sama.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{platformOptions.map(platform => <label key={platform.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-3 text-sm"><input type="checkbox" checked={platforms.includes(platform.id)} onChange={() => togglePlatform(platform.id)} className="h-4 w-4 accent-primary"/>{platform.label}</label>)}</div></div>
        <div className="mt-6"><h3 className="text-sm font-semibold">3. Masukkan kriteria pencarian</h3>
          {method==='issue' ? <div className="mt-3 max-w-xl"><label className="text-xs font-medium">Kategori isu</label><select value={issue} onChange={event=>setIssue(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{customIssues.map(item=><option key={item} value={item}>{item}</option>)}</select><p className="mt-2 text-xs text-muted-foreground">Kategori isu dikirim sebagai keyword pencarian. Perluasan query per isu dapat ditambahkan dari Pengaturan.</p></div>
          : method==='import' ? <div className="mt-3 max-w-xl"><label className="text-xs font-medium">File daftar akun (CSV atau TXT)</label><Input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={event=>setAccountFile(event.target.files?.[0]??null)} className="mt-1"/><p className="mt-2 text-xs text-muted-foreground">Satu username per baris atau kolom pertama CSV. Maksimal 100 akun per proses. XLS/XLSX belum aktif; ekspor menjadi CSV UTF-8.</p></div>
          : <div className="mt-3 max-w-3xl"><label className="text-xs font-medium">{method==='profile'?'Username, nama akun, atau URL profil':method==='hashtag'?'Hashtag (satu atau beberapa)':'Kata kunci atau frasa (satu per baris)'}</label><textarea value={query} onChange={event=>setQuery(event.target.value)} rows={4} placeholder={method==='profile'?'@username\nNama akun\nhttps://www.instagram.com/username/':method==='hashtag'?'#EkonomiIndonesia\n#KebijakanPublik':'kebijakan pemerintah\nanggaran negara'} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/><p className="mt-2 text-xs text-muted-foreground">{method==='hashtag'?'Hashtag diproses sebagai keyword pada endpoint pencarian unggahan yang tersedia.':'Pisahkan beberapa masukan dengan baris baru. Pencarian akan dilakukan per masukan dan platform.'}</p></div>}
        </div>

        <div className="mt-6 rounded-lg border border-border bg-muted/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="text-sm font-semibold">4. Kriteria kualifikasi kandidat KOL</h4><p className="mt-1 text-xs text-muted-foreground">Kriteria mengikuti checklist platform di atas. Setiap platform memiliki ambang sendiri dan disimpan ke database sesuai platform yang dipilih.</p></div><Button type="button" size="sm" variant="outline" onClick={()=>void persistKolFilter()}>Simpan kriteria platform terpilih</Button></div>
          {platforms.length===0 ? <p className="mt-3 text-xs text-muted-foreground">Pilih minimal satu platform pada bagian 2 untuk menampilkan kriterianya.</p> : <div className="mt-4 space-y-4">{platforms.map(platform=>{const key=platform as KolPlatform;const filter=kolFilters[key];return <div key={key} className="rounded-lg border border-border bg-background p-4">
            <h5 className="text-sm font-semibold">{platformOptions.find(item=>item.id===platform)?.label}</h5>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {([{key:'min_followers',label:'Minimum follower'},{key:'min_avg_likes',label:'Minimum rata-rata likes'},{key:'min_avg_comments',label:'Minimum rata-rata komentar'},{key:'min_views',label:'Minimum views'},{key:'min_engagement_rate',label:'Minimum engagement rate (%)'},{key:'min_posts',label:'Minimum jumlah konten'},{key:'active_within_days',label:'Aktif dalam (hari)'}] as const).map(field=><label key={field.key} className="text-xs font-medium">{field.label}<Input type="number" min="0" step={field.key==='min_engagement_rate'?'0.1':'1'} value={filter[field.key]} onChange={event=>updateKolFilter(key,field.key,Math.max(0,Number(event.target.value)||0))} className="mt-1 h-9"/></label>)}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={filter.require_original_content} onChange={event=>updateKolFilter(key,'require_original_content',event.target.checked)}/>Wajibkan indikator konten orisinal bila tersedia</label>
            <div className="mt-3"><p className="text-xs font-semibold">Jenis akun yang dikecualikan</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{exclusionOptions.map(item=><label key={item} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={filter.excluded_account_types.includes(item)} onChange={event=>updateKolFilter(key,'excluded_account_types',event.target.checked?[...filter.excluded_account_types,item]:filter.excluded_account_types.filter(value=>value!==item))}/>{item}</label>)}</div></div>
          </div>;})}</div>}
          <p className="mt-3 text-[10px] text-muted-foreground">Metrik yang tidak tersedia dari SocioAPI tetap ditandai belum tersedia dan tidak dianggap nol. Saat pencarian dijalankan, kriteria untuk setiap platform terpilih ikut disimpan otomatis.</p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3"><Button onClick={() => void runSearch()} disabled={running || platforms.length===0}>{running?<Loader2 className="animate-spin"/>:<Search size={15}/>}Mulai pencarian SocioAPI</Button><span className="text-xs text-muted-foreground">Setiap permintaan dapat menggunakan kredit sesuai ketentuan endpoint SocioAPI.</span></div>
      </section>
      {showSettings && <section className="mt-5 grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-2"><div><h2 className="font-semibold">Kategori isu</h2><div className="mt-3 flex gap-2"><Input value={newIssue} onChange={event=>setNewIssue(event.target.value)} placeholder="Tambah kategori isu"/><Button onClick={()=>{if(newIssue.trim()&&!customIssues.includes(newIssue.trim()))setCustomIssues(current=>[...current,newIssue.trim()]);setNewIssue('');}}>Tambah</Button></div><div className="mt-3 flex flex-wrap gap-2">{customIssues.map(item=><button key={item} onClick={()=>setCustomIssues(current=>current.filter(value=>value!==item))} className="rounded-full border border-border px-3 py-1 text-xs">{item} ×</button>)}</div><p className="mt-2 text-[10px] text-muted-foreground">Kategori isu dan daftar pengecualian disimpan pada pengaturan akun Anda.</p></div><div><h2 className="font-semibold">Pengecualian jenis akun</h2><p className="mt-2 text-xs text-muted-foreground">Tandai indikasi akun yang perlu dikecualikan atau diperiksa manual. Sistem tidak menyimpulkan karakter pemilik akun.</p><div className="mt-3 grid grid-cols-2 gap-2">{exclusionOptions.map(item=><label key={item} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={excluded.includes(item)} onChange={event=>setExcluded(current=>event.target.checked?[...current,item]:current.filter(value=>value!==item))}/>{item}</label>)}<div className="mt-4"><Button size="sm" onClick={() => void saveResearchSettings()}>Simpan pengaturan</Button></div></div></div></section>}

      {results.length>0 && <section className="mt-7 space-y-4"><div className="grid gap-3 sm:grid-cols-3"><div className="kpi-card"><span className="text-xs text-muted-foreground">Hasil terkumpul</span><div className="kpi-number">{allItems.length.toLocaleString('id-ID')}</div></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Permintaan berhasil</span><div className="kpi-number">{totalSucceeded}/{results.length}</div></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Kredit dilaporkan</span><div className="kpi-number">{totalCredits.toLocaleString('id-ID')}</div></div></div>
        <div className="rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Hasil pencarian</h2><p className="text-xs text-muted-foreground">Data mentah berasal dari respons SocioAPI dan disimpan pada riwayat monitoring.</p></div><Button variant="outline" size="sm" onClick={()=>setResults([])}>Bersihkan tampilan</Button></div>
          <div className="mt-4 space-y-2">{results.map((result,index)=><div key={index} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"><div><p className="text-xs font-semibold">{platformOptions.find(item=>item['id']===result.platform)?.label} · {methodOptions.find(item=>item['id']===result.method)?.label}</p><p className="mt-1 text-[11px] text-muted-foreground">{result.message} · HTTP {result.http_status||'—'} · {result.items.length} hasil · {result.credits===null?'Kredit belum dilaporkan':result.credits+' kredit'}</p></div><span className={`rounded-full px-2 py-1 text-[10px] ${result.http_status>=200&&result.http_status<300?'bg-emerald-500/10 text-emerald-700':'bg-destructive/10 text-destructive'}`}>{result.http_status>=200&&result.http_status<300?'Berhasil':'Gagal'}</span></div>)}</div>
          <div className="mt-5 border-t border-border pt-4">
            <div className="mb-3"><h3 className="text-sm font-semibold">Tabel hasil pencarian akun</h3><p className="mt-1 text-xs text-muted-foreground">Identitas, tipe hasil, platform, kategori AI, dan metrik dari data SocioAPI.</p></div>
            <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Input value={tableSearch} onChange={event=>setTableSearch(event.target.value)} placeholder="Search username, caption, hashtag..." />
              <select value={tablePlatform} onChange={event=>setTablePlatform(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Semua platform</option>{platformOptions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select>
              <select value={tableMethod} onChange={event=>setTableMethod(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Semua tipe</option>{methodOptions.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select>
              <div className="flex gap-2"><select value={tableSort} onChange={event=>setTableSort(event.target.value)} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"><option value="followers">Sort: Followers</option><option value="username">Sort: Username</option><option value="platform">Sort: Platform</option></select><Button variant="outline" size="sm" onClick={()=>setTableSortDirection(v=>v==='asc'?'desc':'asc')}>{tableSortDirection==='asc'?'A–Z / ↑':'Z–A / ↓'}</Button></div>
            </div>
            <div className="mb-3 flex flex-wrap gap-2"><span className="self-center text-xs text-muted-foreground">{visibleItems.length} dari {allItems.length} akun/unggahan</span><Button size="sm" variant="outline" onClick={()=>exportRows('csv',visibleItems,'hasil-pencarian-akun')}><Download size={13}/>CSV</Button><Button size="sm" variant="outline" onClick={()=>exportRows('xls',visibleItems,'hasil-pencarian-akun')}>Excel</Button><Button size="sm" variant="outline" onClick={()=>exportRows('html',visibleItems,'hasil-pencarian-akun')}>HTML</Button><Button size="sm" variant="outline" onClick={()=>exportRows('md',visibleItems,'hasil-pencarian-akun')}>MD</Button><Button size="sm" variant="outline" onClick={()=>exportRows('json',visibleItems,'hasil-pencarian-akun')}>JSON</Button><Button size="sm" variant="outline" onClick={()=>exportRows('pdf',visibleItems,'hasil-pencarian-akun')}>PDF</Button></div>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[1320px] text-left text-xs">
                <thead className="bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-3">Avatar</th><th className="px-3 py-3">Username</th><th className="px-3 py-3">Type</th><th className="px-3 py-3">Platform</th><th className="px-3 py-3">Kategori</th><th className="px-3 py-3">Link Profile</th><th className="px-3 py-3">Hashtag</th><th className="px-3 py-3">Cuplikan Caption</th><th className="px-3 py-3 text-right">Follower</th><th className="px-3 py-3 text-right">Engagement Rate</th><th className="px-3 py-3">Action</th></tr></thead>
                <tbody className="divide-y divide-border">{visibleItems.map((item,index)=>{
                  const username=String(item['username']??item['user_name']??item['author_username']??item['unique_id']??'');
                  const avatar=safeUrl(item['avatar']??item['avatar_url']??item['profile_picture']??item['author_avatar']??item['profile_image']);
                  const explicitProfile=safeUrl(item['profile_url']??item['profileUrl']??item['author_url']??item['user_url']??item['profile_link']);
                  const platform=item.__platform;
                  const profileUrl=explicitProfile??(username?({instagram:`https://www.instagram.com/${username.replace(/^@/,'')}/`,tiktok:`https://www.tiktok.com/@${username.replace(/^@/,'')}`,twitter:`https://x.com/${username.replace(/^@/,'')}`,threads:`https://www.threads.net/@${username.replace(/^@/,'')}`,youtube:`https://www.youtube.com/@${username.replace(/^@/,'')}`}[platform]):null);
                  const postUrl=safeUrl(item['url']??item['permalink']??item['post_url']??item['web_url']);
                  const hashtagsRaw=item['hashtags']??item['hashtag']??item['tags'];
                  const hashtags=Array.isArray(hashtagsRaw)?hashtagsRaw.map(tag=>typeof tag==='string'?tag:(tag&&typeof tag==='object'?String((tag as Record<string,unknown>)['name']??(tag as Record<string,unknown>)['tag']??''):'')).filter(Boolean).join(' '):typeof hashtagsRaw==='string'?hashtagsRaw:'';
                  const caption=getText(item)??'';
                  const metrics=asRecord(item['metrics']);const statistics=asRecord(item['statistics']);const user=asRecord(item['user']);const profile=asRecord(item['profile']);const author=asRecord(item['author']);
                  const followers=item['follower_count']??item['followers']??item['followers_count']??item['subscriber_count']??item['subscribers']??metrics['follower_count']??metrics['followers']??statistics['follower_count']??statistics['followers']??user['follower_count']??user['followers']??profile['follower_count']??profile['followers']??author['follower_count'];
                  const directEr=item['engagement_rate']??item['engagementRate']??item['er']??metrics['engagement_rate']??statistics['engagement_rate'];
                  const followerNumber=Number(followers);const recentPosts=Array.isArray(item['latest_posts'])?item['latest_posts']:Array.isArray(item['recent_posts'])?item['recent_posts']:Array.isArray(item['posts'])?item['posts']:[];
                  const postRates=recentPosts.map(post=>{const p=asRecord(post);const likes=Number(p['like_count']??p['likes']);const comments=Number(p['comment_count']??p['comments']);return followerNumber>0&&Number.isFinite(likes)&&Number.isFinite(comments)?((likes+comments)/followerNumber)*100:null;}).filter((v):v is number=>v!==null);
                  const er=directEr!==undefined&&directEr!==null?Number(directEr):postRates.length?postRates.reduce((sum,v)=>sum+v,0)/postRates.length:null;
                  const displayName=String((item['name']??item['full_name']??item['author_name']??username)||'Akun tidak diketahui');
                  const matchedAnalysis=analysisRows.find(row=>String(row['source_search_id']??row['search_id']??'')===String(item.__source_id??''));
                  const category=matchedAnalysis?String(matchedAnalysis['manual_category']??matchedAnalysis['category']??'Belum diklasifikasi'):'Belum dianalisis';
                  return <tr key={String(item['original_id']??item['id']??(platform+'-'+index))} className="align-top hover:bg-muted/30">
                    <td className="px-3 py-3">{avatar?<img src={avatar} alt={displayName} className="h-10 w-10 rounded-full border border-border object-cover"/>:<div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground"><UserRound size={17}/></div>}</td>
                    <td className="px-3 py-3"><div className="font-semibold">{username?'@'+username.replace(/^@/,''):displayName}</div></td>
                    <td className="px-3 py-3">{methodOptions.find(m=>m.id===item.__method)?.label??'—'}</td>
                    <td className="px-3 py-3">{platformOptions.find(p=>p.id===platform)?.label??platform}</td>
                    <td className="px-3 py-3">{category}</td>
                    <td className="px-3 py-3">{profileUrl?<a href={profileUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">Buka profil <ExternalLink size={11} className="inline"/></a>:'—'}</td>
                    <td className="max-w-[160px] px-3 py-3"><span className="line-clamp-2 break-words text-primary">{hashtags||'—'}</span></td>
                    <td className="max-w-[260px] px-3 py-3"><p className="line-clamp-3 whitespace-pre-wrap break-words">{caption||'—'}</p></td>
                    <td className="px-3 py-3 text-right tabular-nums">{followers===undefined||followers===null?'—':metric(followers)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{er===null||!Number.isFinite(er)?'—':er.toFixed(2)+'%'}</td>
                    <td className="px-3 py-3"><Button size="sm" variant="outline" onClick={()=>setDetailItem({...item,__display_name:displayName,__profile_url:profileUrl,__post_url:postUrl,__category:category})}><Eye size={13}/>Lihat Detail</Button></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
            {visibleItems.length===0&&<p className="mt-3 text-center text-xs text-muted-foreground">Tidak ada hasil yang cocok dengan pencarian/filter.</p>}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Sparkles size={17} className="text-primary"/><h2 className="text-lg font-bold">Analisis AI berbasis bukti</h2></div><Button onClick={() => void runAiAnalysis()} disabled={aiRunning || !results.some(result=>result.source_id)}>{aiRunning?<Loader2 className="animate-spin"/>:<Sparkles size={15}/>}Analisis unggahan terpilih</Button></div><p className="mt-2 text-xs text-muted-foreground">AI memakai teks dari hasil SocioAPI yang berhasil dan tersimpan. Kutipan pendukung diperiksa kembali agar cocok secara verbatim dengan sumber. Tingkat keyakinan hanya mengukur kecukupan bukti untuk klasifikasi bahasa.</p>
          <div className="mt-3 flex flex-wrap gap-2">{results.filter(result=>result.source_id).map((result,index)=><span key={result.source_id} className="rounded-full border border-border px-3 py-1 text-[10px]">{platformOptions.find(item=>item['id']===result.platform)?.label} · sumber {index+1}</span>)}</div>
          {analysisRows.length>0 && <><div className="mt-4 flex flex-wrap gap-2"><Input value={analysisSearch} onChange={event=>setAnalysisSearch(event.target.value)} placeholder="Cari topik, ringkasan, bukti..." className="max-w-xs"/><select value={analysisCategoryFilter} onChange={event=>setAnalysisCategoryFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Semua kategori</option>{[...new Set(analysisRows.map(row=>String(row['manual_category']??row['category']??'')).filter(Boolean))].map(value=><option key={value} value={value}>{value}</option>)}</select><select value={analysisSort} onChange={event=>setAnalysisSort(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="published_at">Sort: Tanggal</option><option value="topic">Sort: Topik</option><option value="confidence">Sort: Keyakinan</option><option value="platform">Sort: Platform</option></select><Button size="sm" variant="outline" onClick={()=>setAnalysisSortDirection(v=>v==='asc'?'desc':'asc')}>{analysisSortDirection==='asc'?'↑ Asc':'↓ Desc'}</Button></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>exportRows('csv',visibleAnalyses,'analisis-ai')}>CSV</Button><Button size="sm" variant="outline" onClick={()=>exportRows('xls',visibleAnalyses,'analisis-ai')}>Excel</Button><Button size="sm" variant="outline" onClick={()=>exportRows('html',visibleAnalyses,'analisis-ai')}>HTML</Button><Button size="sm" variant="outline" onClick={()=>exportRows('md',visibleAnalyses,'analisis-ai')}>Markdown</Button><Button size="sm" variant="outline" onClick={()=>exportRows('json',visibleAnalyses,'analisis-ai')}>JSON</Button><Button size="sm" variant="outline" onClick={()=>exportRows('pdf',visibleAnalyses,'analisis-ai')}>PDF</Button></div><div className="mt-4 grid gap-2 sm:grid-cols-2"><div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold">Distribusi kategori</p><div className="mt-2 flex flex-wrap gap-2">{Object.entries(categoryDistribution).map(([name,count])=><span key={name} className="rounded-full border border-border px-2 py-1 text-[10px]">{name}: {count}</span>)}</div></div><div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold">Distribusi format</p><div className="mt-2 flex flex-wrap gap-2">{Object.entries(formatDistribution).map(([name,count])=><span key={name} className="rounded-full border border-border px-2 py-1 text-[10px]">{name}: {count}</span>)}</div></div></div><div className="mt-5 space-y-3">{visibleAnalyses.map((row,index)=>{const categories=['PROVOKE','INFLUENCE','INFLUENCER','CAMPURAN','TIDAK RELEVAN','PERLU VERIFIKASI'];const formats=['Political Satire','Political Commentary','Economic Commentary','Independent Media','Data & Research','Social Criticism','Public Policy Analysis','Investigative Journalism','Digital Activism','Lainnya'];const id=String(row['id']??index);return <article key={id} className="rounded-lg border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{String(row['topic']||'Topik belum teridentifikasi')}</strong><span className="rounded-full border border-border px-2 py-1 text-[10px]">{String(row['platform'])} · Keyakinan {String(row['confidence'])}</span></div><p className="mt-2 text-xs leading-relaxed">{String(row['summary'])}</p><p className="mt-2 text-xs text-muted-foreground">Alasan: {String(row['reason'])}</p><blockquote className="mt-3 border-l-2 border-primary pl-3 text-xs italic">{String(row['supporting_excerpt'])}</blockquote><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Kategori AI / koreksi manual<select value={String(row['manual_category']??row['category'])} onChange={event=>void updateManualClassification(id,'manual_category',event.target.value===String(row['category'])?'':event.target.value)} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-xs">{categories.map(value=><option key={value} value={value}>{value}</option>)}</select></label><label className="text-xs font-medium">Format AI / koreksi manual<select value={String(row['manual_format']??row['format'])} onChange={event=>void updateManualClassification(id,'manual_format',event.target.value===String(row['format'])?'':event.target.value)} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-xs">{formats.map(value=><option key={value} value={value}>{value}</option>)}</select></label></div><div className="mt-3 flex flex-wrap gap-3 text-[10px] text-muted-foreground"><span>Status: {String(row['verification_status'])}</span><span>Tanggal: {String(row['published_at']??'Data belum tersedia')}</span><span>URL: {String(row['source_url']??'Data belum tersedia')}</span></div><p className="mt-2 text-[10px] text-muted-foreground">Keterbatasan: {String(row['limitation_note'])}</p><div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="outline" onClick={()=>void editAnalysis(row)}><Pencil size={13}/>Edit</Button><Button size="sm" variant="destructive" onClick={()=>void deleteAnalysis(id)}><Trash2 size={13}/>Delete</Button></div></article>})}</div></>}
        </div>

      </section>}
      {detailItem && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Detail hasil pencarian"><div className="max-h-[85vh] w-full max-w-3xl overflow-auto rounded-xl border border-border bg-background p-5 shadow-xl"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Detail hasil pencarian</h2><Button size="sm" variant="outline" onClick={()=>setDetailItem(null)}>Tutup</Button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Username / Nama</p><p className="text-sm font-semibold">{String(detailItem['username']??detailItem['user_name']??detailItem['name']??detailItem['__display_name']??'Tidak tersedia')}</p></div><div><p className="text-xs text-muted-foreground">Platform</p><p className="text-sm">{platformOptions.find(p=>p.id===detailItem['__platform'])?.label??String(detailItem['__platform']??'—')}</p></div><div><p className="text-xs text-muted-foreground">Tipe</p><p className="text-sm">{methodOptions.find(m=>m.id===detailItem['__method'])?.label??'—'}</p></div><div><p className="text-xs text-muted-foreground">Kategori</p><p className="text-sm">{String(detailItem['__category']??'Belum dianalisis')}</p></div><div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Link</p>{detailItem['__profile_url']?<a className="text-sm text-primary underline" href={String(detailItem['__profile_url'])} target="_blank" rel="noreferrer">Buka profil</a>:detailItem['__post_url']?<a className="text-sm text-primary underline" href={String(detailItem['__post_url'])} target="_blank" rel="noreferrer">Buka unggahan</a>:<span className="text-sm">Tidak tersedia</span>}</div></div><div className="mt-4"><h3 className="text-sm font-semibold">Data mentah SocioAPI</h3><pre className="mt-2 max-h-[42vh] overflow-auto rounded-lg bg-muted p-3 text-[11px]">{JSON.stringify(detailItem,null,2)}</pre></div></div></div>}
    </main>
  </div></div>;
}
