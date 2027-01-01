import { createFileRoute, Link } from '@tanstack/react-router';
import { AppSidebar } from '@/components/app-sidebar';
import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, Plus, Wrench, Trash2, Database, BarChart3, MessagesSquare, Loader2, Sparkles, Search, ExternalLink, Heart, MessageCircle, Repeat2, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { lovable } from '@/integrations/lovable';
import { toast } from 'sonner';
import { asRecord, getItems, display } from '@/features/monitoring/data';
import { analyzeCustomToolWithGemini, type GeminiAnalysisResult } from '@/features/monitoring/custom-tools-ai.functions';
import { searchSocioAPI } from '@/features/monitoring/search.functions';

type ToolRecord = {
  id: string; name: string; description: string; subject_type: 'brand' | 'topic' | 'keyword';
  subject: string; platforms: string[]; source_search_ids: string[]; analysis_config?: Record<string, unknown>; created_at: string;
};
type SourceRecord = { id: string; platform: string; action: string; params_json: unknown; response_json: unknown; result_count: number; created_at: string; credits_used?: number | null; http_status?: number };
type RunRecord = { id: string; custom_tool_id: string; status: 'running' | 'succeeded' | 'partial' | 'failed'; platforms: string[]; total_results: number; credits_used: number; source_search_ids: string[]; error_message: string | null; created_at: string; completed_at: string | null };
const platformLabels: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', twitter: 'X / Twitter', facebook: 'Facebook', youtube: 'YouTube', threads: 'Threads', news: 'News', tv: 'TV Broadcast', radio: 'Radio Broadcast', core: 'SOCIOAPI Core' };


type Sentiment = 'positive' | 'negative' | 'neutral';
const positiveWords = ['bagus','baik','puas','suka','cinta','hebat','mantap','keren','terbaik','percaya','berhasil','sukses','rekomendasi','terima kasih','love','great','good','excellent','amazing','happy','support','trusted','worth it','inovatif','solutif','membantu'];
const negativeWords = ['buruk','jelek','kecewa','benci','marah','gagal','bohong','penipuan','masalah','lambat','mahal','rusak','komplain','keluhan','ancaman','krisis','hoaks','scam','bad','hate','angry','terrible','worst','fraud','problem','disappointed','complaint','boycott','korupsi','skandal'];
const crisisWords = ['ancaman','boikot','boikot','skandal','korupsi','penipuan','fraud','scam','viral','kecaman','kecelakaan','kebocoran','data breach','hoaks','fitnah','protes','demo','krisis','boycott','lawsuit','investigation','recall','kontaminasi'];
function recordText(item: Record<string, unknown>) {
  return [item['text'],item['post'],item['caption'],item['title'],item['description'],item['content'],item['message']].filter(v => typeof v === 'string').join(' ').toLowerCase();
}
function classifySentiment(text: string): { sentiment: Sentiment; score: number; positive: number; negative: number } {
  const positive = positiveWords.reduce((n,word) => n + (text.includes(word) ? 1 : 0), 0);
  const negative = negativeWords.reduce((n,word) => n + (text.includes(word) ? 1 : 0), 0);
  const score = positive - negative;
  return { sentiment: score > 0 ? 'positive' : score < 0 ? 'negative' : 'neutral', score, positive, negative };
}
function intelligence(items: Array<Record<string, unknown>>) {
  const sentiments = { positive: 0, negative: 0, neutral: 0 };
  const daily: Record<string, number> = {};
  const crisis: Array<{ text: string; hits: string[]; platform: string; date: string }> = [];
  const terms: Record<string, number> = {};
  const hashtagCounts: Record<string, number> = {};
  const datedTexts: Array<{ date: string; text: string; tokens: string[]; platform: string }> = [];
  let engagement = 0;
  const stopWords = new Set(['yang','dengan','untuk','dari','pada','dalam','karena','adalah','atau','akan','bisa','sudah','tidak','juga','agar','oleh','lebih','saat','kami','kita','mereka','this','that','with','from','have','your','about','there','their','what','when','where','which','were','been','being','into','over','under','https','http','www','com']);
  for (const item of items) {
    const text = recordText(item);
    const result = classifySentiment(text);
    sentiments[result.sentiment]++;
    const dateValue = item['published_at'] ?? item['publish_date'] ?? item['created_at'] ?? item['__created_at'];
    const date = typeof dateValue === 'number' ? new Date(dateValue > 1e12 ? dateValue : dateValue * 1000) : dateValue ? new Date(String(dateValue)) : new Date(String(item['__created_at'] ?? Date.now()));
    const day = Number.isNaN(date.getTime()) ? 'Unknown' : date.toISOString().slice(0,10);
    daily[day] = (daily[day] ?? 0) + 1;
    const hits = crisisWords.filter(word => text.includes(word));
    if (hits.length) crisis.push({ text: text.slice(0,240), hits, platform: String(item['__platform'] ?? item['platform'] ?? 'unknown'), date: day });
    const rawTags = Array.isArray(item['hashtags']) ? item['hashtags'] : [];
    const textTags = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
    for (const raw of [...rawTags, ...textTags]) if (typeof raw === 'string') {
      const tag = raw.replace(/^#/,'').trim().toLowerCase();
      if (tag) hashtagCounts[tag] = (hashtagCounts[tag] ?? 0) + 1;
    }
    const engagementValue = Number(item['engagement'] ?? 0) || (Number(item['likes'] ?? item['like_count'] ?? 0) + Number(item['comments'] ?? item['comment_count'] ?? 0) + Number(item['shares'] ?? item['share_count'] ?? 0));
    engagement += engagementValue;
    const tokens = [...new Set((text.match(/[\p{L}\p{N}_]{4,}/gu) ?? []).filter(word => !stopWords.has(word) && !/^\d+$/.test(word)))];
    for (const word of tokens) terms[word] = (terms[word] ?? 0) + 1;
    datedTexts.push({ date: day, text: text.slice(0,240), tokens, platform: String(item['__platform'] ?? item['platform'] ?? 'unknown') });
  }
  const total = items.length;
  const positivePct = total ? sentiments.positive / total * 100 : 0;
  const negativePct = total ? sentiments.negative / total * 100 : 0;
  const neutralPct = total ? sentiments.neutral / total * 100 : 0;
  const reputation = total ? Math.max(0,Math.min(100,Math.round(50 + positivePct * .5 - negativePct * .7))) : null;
  const days = Object.entries(daily).filter(([day]) => day !== 'Unknown').sort(([a],[b]) => a.localeCompare(b));
  const last = days.slice(-7).reduce((n,[,v]) => n+v,0);
  const previous = days.slice(-14,-7).reduce((n,[,v]) => n+v,0);
  const trend = previous ? Math.round((last-previous)/previous*100) : null;
  const crisisScore = total ? Math.min(100,Math.round(negativePct * .55 + Math.min(30,crisis.length / total * 300) + (trend && trend > 50 ? 15 : 0))) : 0;
  const topTerms = Object.entries(terms).sort((a,b)=>b[1]-a[1]).slice(0,12);
  const topHashtags = Object.entries(hashtagCounts).sort((a,b)=>b[1]-a[1]).slice(0,12);
  const topicClusters = topTerms.slice(0,6).map(([seed]) => {
    const matched = datedTexts.filter(entry => entry.tokens.includes(seed));
    return { name: seed, count: matched.length, platforms: [...new Set(matched.map(entry => entry.platform))], examples: matched.slice(0,2).map(entry => entry.text) };
  }).filter(cluster => cluster.count > 1);
  const validDays = days.map(([day]) => day);
  const latestDay = validDays.length ? new Date(validDays[validDays.length-1] + 'T00:00:00Z') : null;
  const recentStart = latestDay ? new Date(latestDay.getTime() - 2*86400000).toISOString().slice(0,10) : '';
  const previousStart = latestDay ? new Date(latestDay.getTime() - 5*86400000).toISOString().slice(0,10) : '';
  const recentTerms: Record<string,number> = {}, previousTerms: Record<string,number> = {};
  for (const entry of datedTexts) {
    if (!entry.date || entry.date === 'Unknown') continue;
    const target = entry.date >= recentStart ? recentTerms : entry.date >= previousStart ? previousTerms : null;
    if (target) for (const token of entry.tokens) target[token] = (target[token] ?? 0) + 1;
  }
  const risingTopics = Object.entries(recentTerms).map(([term,count]) => {
    const baseline = previousTerms[term] ?? 0;
    return { term, recent: count, previous: baseline, growth: baseline ? Math.round((count-baseline)/baseline*100) : count >= 2 ? 100 : 0 };
  }).filter(item => item.recent >= 2 && (item.previous === 0 || item.growth >= 50))
    .sort((a,b) => (b.recent-b.previous) - (a.recent-a.previous)).slice(0,8);
  const recentIssues: Record<string,number> = {}, previousIssues: Record<string,number> = {};
  for (const signal of crisis) for (const hit of signal.hits) {
    if (signal.date >= recentStart) recentIssues[hit] = (recentIssues[hit] ?? 0) + 1;
    else if (signal.date >= previousStart) previousIssues[hit] = (previousIssues[hit] ?? 0) + 1;
  }
  const emergingIssues = Object.entries(recentIssues).map(([issue,count]) => ({ issue, count, previous: previousIssues[issue] ?? 0 }))
    .filter(issue => issue.count >= 2 && issue.count > issue.previous).sort((a,b)=>b.count-a.count).slice(0,8);
  return { total, sentiments, positivePct, negativePct, neutralPct, reputation, days, trend, crisis, crisisScore, engagement, topTerms, topHashtags, topicClusters, risingTopics, emergingIssues };
}

export const Route = createFileRoute('/custom-tools')({
  head: () => ({ meta: [{ title: 'Custom Tools — SocioScope' }, { name: 'description', content: 'Build custom social intelligence tools from your saved monitoring data.' }, { property: 'og:title', content: 'Custom Tools — SocioScope' }, { property: 'og:description', content: 'Build custom social intelligence tools from your saved monitoring data.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: CustomToolsPage,
});

function CustomToolsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [tools, setTools] = useState<ToolRecord[]>([]);
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [runLoading, setRunLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedTool, setSelectedTool] = useState<ToolRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [subjectType, setSubjectType] = useState<'brand' | 'topic' | 'keyword'>('brand');
  const [subject, setSubject] = useState('');
  const [competitorName, setCompetitorName] = useState('');
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [platformFilter, setPlatformFilter] = useState('all');
  const [feedPlatformFilter, setFeedPlatformFilter] = useState('all');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<GeminiAnalysisResult | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) { setUserId(data.session?.user.id ?? null); setAuthLoading(false); } }).catch(() => { if (active) setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  async function loadWorkspace(id = userId) {
    if (!id) return;
    setLoading(true);
    const [toolResult, sourceResult, runResult] = await Promise.all([
      supabase.from('custom_tools').select('id,name,description,subject_type,subject,platforms,source_search_ids,analysis_config,created_at').eq('user_id', id).order('updated_at', { ascending: false }),
      supabase.from('monitoring_searches').select('id,platform,action,params_json,response_json,result_count,created_at,credits_used,http_status').eq('user_id', id).gte('http_status', 200).lt('http_status', 400).order('created_at', { ascending: false }).limit(100),
      supabase.from('custom_tool_runs').select('id,custom_tool_id,status,platforms,total_results,credits_used,source_search_ids,error_message,created_at,completed_at').eq('user_id', id).order('created_at', { ascending: false }).limit(50),
    ]);
    if (toolResult.error) toast.error('Custom Tools gagal dimuat: ' + toolResult.error.message);
    else setTools((toolResult.data ?? []).map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      subject_type: row.subject_type === 'topic' || row.subject_type === 'keyword' ? row.subject_type : 'brand',
      subject: row.subject,
      platforms: Array.isArray(row.platforms) ? row.platforms : [],
      source_search_ids: Array.isArray(row.source_search_ids) ? row.source_search_ids : [],
      analysis_config: asRecord(row.analysis_config),
      created_at: row.created_at,
    })));
    if (sourceResult.error) {
      console.error('Unable to load monitoring sources:', sourceResult.error.message);
      toast.error('Sumber monitoring gagal dimuat. Periksa akses database.');
    } else {
      const recentSources = (sourceResult.data ?? []) as SourceRecord[];
      const referencedIds = [...new Set((toolResult.data ?? []).flatMap(row => Array.isArray(row.source_search_ids) ? row.source_search_ids.filter((id): id is string => typeof id === 'string') : []))];
      const loadedIds = new Set(recentSources.map(source => source.id));
      const missingIds = referencedIds.filter(id => !loadedIds.has(id));
      if (missingIds.length) {
        const referencedResult = await supabase.from('monitoring_searches')
          .select('id,platform,action,params_json,response_json,result_count,created_at,credits_used,http_status')
          .eq('user_id', id).in('id', missingIds)
          .gte('http_status', 200).lt('http_status', 400);
        if (referencedResult.error) {
          console.error('Unable to load referenced monitoring sources:', referencedResult.error.message);
          toast.error('Sebagian sumber lama pada dashboard topik gagal dimuat.');
        } else {
          const merged = [...recentSources, ...((referencedResult.data ?? []) as SourceRecord[])];
          setSources(merged);
        }
      } else setSources(recentSources);
    }
    if (runResult.error) toast.error('Riwayat eksekusi Custom Tools gagal dimuat.');
    else setRuns((runResult.data ?? []) as RunRecord[]);
    setLoading(false);
  }

  useEffect(() => { if (userId) void loadWorkspace(userId); else { setTools([]); setSources([]); setRuns([]); } }, [userId]);

  const selectedSourcesData = useMemo(() => sources.filter(source => selectedSources.includes(source.id)), [sources, selectedSources]);
  const sourceStats = useMemo(() => {
    const platformCounts: Record<string, number> = {};
    let total = 0;
    const matchingItems: Array<{ platform: string; item: Record<string, unknown>; created_at: string }> = [];
    for (const source of selectedSourcesData) {
      platformCounts[source.platform] = (platformCounts[source.platform] ?? 0) + source.result_count;
      const payload = asRecord(source.response_json);
      for (const item of getItems(payload)) matchingItems.push({ platform: source.platform, item: item as Record<string, unknown>, created_at: source.created_at });
      total += source.result_count;
    }
    return { platformCounts, total, matchingItems };
  }, [selectedSourcesData]);

  function resetForm() {
    setName(''); setDescription(''); setSubjectType('brand'); setSubject(''); setCompetitorName(''); setSelectedSources([]); setSelectedPlatforms([]); setCreating(true); setSelectedTool(null);
  }
  async function saveTool() {
    if (!userId) { setAuthOpen(true); return; }
    if (name.trim().length < 2 || !subject.trim()) { toast.error('Nama tool dan brand/topic/keyword wajib diisi.'); return; }
    setSaving(true);
    if (!selectedPlatforms.length && !selectedSources.length) { toast.error('Pilih minimal satu platform untuk pencarian live atau satu sumber monitoring tersimpan.'); return; }
    const platforms = [...new Set([...selectedPlatforms, ...selectedSourcesData.map(source => source.platform)])];
    const payload = { name: name.trim(), description: description.trim(), subject_type: subjectType, subject: subject.trim(), platforms, source_search_ids: selectedSources, analysis_config: { source: 'socioapi_live_and_saved_monitoring', version: 3, competitor_name: competitorName.trim() || null, analysis_method: 'transparent_lexicon_heuristics' }, updated_at: new Date().toISOString() };
    const result = selectedTool
      ? await supabase.from('custom_tools').update(payload).eq('id', selectedTool.id).eq('user_id', userId).select('id').single()
      : await supabase.from('custom_tools').insert({ ...payload, user_id: userId }).select('id').single();
    setSaving(false);
    if (result.error) { toast.error('Tool gagal disimpan: ' + result.error.message); return; }
    toast.success(selectedTool ? 'Custom Tool diperbarui.' : 'Custom Tool berhasil dibuat.');
    setCreating(false); setSelectedTool(null); await loadWorkspace(userId);
  }
  function editTool(tool: ToolRecord) {
    setSelectedTool(tool); setName(tool.name); setDescription(tool.description); setSubjectType(tool.subject_type); setSubject(tool.subject); setCompetitorName(String(tool.analysis_config?.['competitor_name'] ?? '')); setSelectedSources(tool.source_search_ids); setSelectedPlatforms(tool.platforms); setCreating(true);
  }
  async function deleteTool(tool: ToolRecord) {
    if (!userId) { setAuthOpen(true); return; }
    if (!window.confirm('Hapus Custom Tool ini? Data monitoring sumber tidak akan dihapus.')) return;
    const { error } = await supabase.from('custom_tools').delete().eq('id', tool.id).eq('user_id', userId);
    if (error) toast.error('Tool tidak dapat dihapus: ' + error.message);
    else { toast.success('Custom Tool dihapus.'); if (selectedTool?.id === tool.id) { setSelectedTool(null); setCreating(false); } await loadWorkspace(userId); }
  }
  async function runAiAnalysis(toolId: string) {
    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await analyzeCustomToolWithGemini({ data: { toolId } });
      setAiResult(result);
      toast.success('Analisis AI berhasil dibuat dari data monitoring tersimpan.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Analisis Gemini gagal dijalankan.');
    } finally {
      setAiLoading(false);
    }
  }
  async function runCustomTool(tool: ToolRecord) {
    if (!userId) { setAuthOpen(true); return; }
    const platforms = [...new Set(tool.platforms)].filter(platform => platformLabels[platform]);
    if (!platforms.length) { toast.error('Pilih minimal satu platform di Edit Custom Tool sebelum menjalankan pencarian.'); return; }
    if (!window.confirm(`Jalankan pencarian SocioAPI untuk ${platforms.length} platform? Setiap endpoint dapat menggunakan kredit SocioAPI.`)) return;
    setRunLoading(true);
    const dateInJakarta = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    const startDate = dateInJakarta(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
    const endDate = dateInJakarta(new Date());
    const runInsert = await supabase.from('custom_tool_runs').insert({
      custom_tool_id: tool.id,
      user_id: userId,
      platforms,
      status: 'running',
      request_config: { action: 'search_post', keyword: tool.subject, event_type: 'post', start_date: startDate, end_date: endDate, page: 1, source: 'custom_tools_live' },
    }).select('id').single();
    if (runInsert.error || !runInsert.data) {
      setRunLoading(false);
      toast.error('Riwayat eksekusi tidak dapat dibuat: ' + (runInsert.error?.message ?? 'database error'));
      return;
    }
    const sourceIds: string[] = [];
    const results: Array<{ platform: string; http_status: number; result_count: number; credits_used: number; message: string | null; saved: boolean }> = [];
    const errors: string[] = [];
    let totalResults = 0;
    let totalCredits = 0;
    for (const platform of platforms) {
      try {
        const response = await searchSocioAPI({ data: {
          platform: platform as 'tiktok' | 'instagram' | 'facebook' | 'youtube' | 'threads' | 'twitter' | 'news' | 'tv' | 'radio',
          action: 'search_post',
          params: {
            keyword: tool.subject,
            event_type: 'post',
            start_date: startDate,
            end_date: endDate,
            page: '1',
            sort_by: 'time',
            sort_order: 'desc',
            size: '10',
          },
        } });
        const payload = asRecord(JSON.parse(response.payloadJSON || '{}'));
        const billing = asRecord(payload['billing']);
        const count = Array.isArray(payload['data']) ? payload['data'].length : 0;
        const credits = Number(billing['credit_used'] ?? billing['credits_used'] ?? 0) || 0;
        const message = typeof payload['message'] === 'string' ? payload['message'] : null;
        const success = response.http_status >= 200 && response.http_status < 400 && payload['status'] !== 'error' && Boolean(response.synced_search_id) && !response.sync_error;
        if (success && response.synced_search_id) sourceIds.push(response.synced_search_id);
        else errors.push(`${platform}: ${message || `HTTP ${response.http_status}`}${response.sync_error ? ' (gagal menyimpan hasil)' : ''}`);
        totalResults += success ? count : 0;
        totalCredits += credits;
        results.push({ platform, http_status: response.http_status, result_count: success ? count : 0, credits_used: credits, message, saved: success });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Request gagal';
        errors.push(`${platform}: ${message.slice(0, 180)}`);
        results.push({ platform, http_status: 0, result_count: 0, credits_used: 0, message: message.slice(0, 180), saved: false });
      }
    }
    const allIds = [...new Set([...tool.source_search_ids, ...sourceIds])];
    const succeeded = results.filter(result => result.saved).length;
    const status = succeeded === platforms.length ? 'succeeded' : succeeded > 0 ? 'partial' : 'failed';
    const finishedAt = new Date().toISOString();
    const toolUpdate = await supabase.from('custom_tools').update({
      platforms,
      source_search_ids: allIds,
      updated_at: finishedAt,
    }).eq('id', tool.id).eq('user_id', userId);
    const runUpdate = await supabase.from('custom_tool_runs').update({
      status,
      source_search_ids: sourceIds,
      total_results: totalResults,
      credits_used: totalCredits,
      result_summary: { platforms: results },
      error_message: errors.length ? errors.join('\n').slice(0, 4000) : null,
      completed_at: finishedAt,
    }).eq('id', runInsert.data.id).eq('user_id', userId);
    setRunLoading(false);
    if (toolUpdate.error || runUpdate.error) toast.error('Pencarian selesai, tetapi metadata eksekusi gagal diperbarui. Refresh untuk memeriksa data tersimpan.');
    else if (status === 'succeeded') toast.success(`Pencarian live selesai: ${totalResults} hasil dari ${platforms.length} platform.`);
    else if (status === 'partial') toast.warning(`Pencarian selesai sebagian: ${succeeded}/${platforms.length} platform berhasil.`);
    else toast.error('Semua pencarian gagal. Periksa status endpoint dan konfigurasi SocioAPI.');
    setSelectedTool({ ...tool, platforms, source_search_ids: allIds });
    await loadWorkspace(userId);
  }
  async function signIn() {
    const response = await lovable.auth.signInWithOAuth('lovable', { redirect_uri: window.location.origin });
    if (response.error) toast.error('Tidak dapat masuk. Silakan coba kembali.');
    else if (!response.redirected) setAuthOpen(false);
  }
  const availableSources = sources.filter(source => platformFilter === 'all' || source.platform === platformFilter);
  const activeTool = selectedTool && !creating ? selectedTool : null;
  const dashboardSources = activeTool ? sources.filter(source => activeTool.source_search_ids.includes(source.id)) : selectedSourcesData;
  const dashboardItems: Array<Record<string, unknown>> = dashboardSources.flatMap(source => getItems(asRecord(source.response_json)).map(item => ({ ...item, __platform: source.platform, __created_at: source.created_at, __source_query: [asRecord(source.params_json)['keyword'], asRecord(source.params_json)['username'], asRecord(source.params_json)['name']].filter(value => typeof value === 'string').join(' ').toLowerCase() })));
  const dashboardTotal = dashboardSources.reduce((sum, source) => sum + (source.result_count || 0), 0);
  const platformSummary = Object.entries(dashboardSources.reduce<Record<string, number>>((acc, source) => { acc[source.platform] = (acc[source.platform] ?? 0) + source.result_count; return acc; }, {}));
  const competitorQuery = String(activeTool?.analysis_config?.['competitor_name'] ?? '').toLowerCase();
  const brandItems = dashboardItems.filter(item => !competitorQuery || !String(item['__source_query'] ?? '').includes(competitorQuery));
  const competitorItems = dashboardItems.filter(item => !!competitorQuery && String(item['__source_query'] ?? '').includes(competitorQuery));
  const brandAnalysis = intelligence(brandItems);
  const competitorAnalysis = intelligence(competitorItems);
  const trendMax = Math.max(1,...brandAnalysis.days.map(([,count])=>count));
  const visibleDashboardItems = [...dashboardItems]
    .filter(item => feedPlatformFilter === 'all' || String(item['__platform']) === feedPlatformFilter)
    .sort((a,b) => {
      const dateOf = (item: Record<string, unknown>) => {
        const value = item['published_at'] ?? item['publish_date'] ?? item['created_at'] ?? item['__created_at'];
        const parsed = typeof value === 'number' ? new Date(value > 1e12 ? value : value * 1000) : new Date(String(value ?? 0));
        return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
      };
      return dateOf(b) - dateOf(a);
    });
  const formatPostDate = (value: unknown) => {
    if (typeof value !== 'string' && typeof value !== 'number') return 'Waktu publikasi tidak tersedia';
    const date = typeof value === 'number' ? new Date(value > 1e12 ? value : value * 1000) : new Date(value);
    return Number.isNaN(date.getTime()) ? 'Waktu publikasi tidak tersedia' : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(date) + ' WIB';
  };
  const safePostUrl = (value: unknown) => {
    if (typeof value !== 'string') return null;
    try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null; } catch { return null; }
  };

  if (authLoading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (!userId) return <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center"><Wrench size={32} className="text-primary" /><h1 className="mt-4 text-2xl font-bold">Custom Tools</h1><p className="mt-2 max-w-md text-sm text-muted-foreground">Masuk untuk membuat dashboard intelligence pribadi.</p><Button className="mt-5" onClick={() => setAuthOpen(true)}>Masuk</Button><Link to="/" className="mt-4 text-sm text-primary">Kembali ke Dashboard</Link><AuthDialog open={authOpen} onOpenChange={setAuthOpen} user={userId} onLovableSignIn={signIn} /></div>;

  return <div className="min-h-screen">
    <AppSidebar />

    <div className="app-main">
      <header className="topbar"><div className="flex items-center gap-2 text-[11px]"><span className="text-muted-foreground">Workspace</span><span className="text-border">/</span><span className="font-semibold">Custom Tools</span></div><div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => void loadWorkspace()} disabled={loading}>Refresh data</Button></div></header>
      <main className="dashboard mx-auto w-full max-w-6xl px-5 py-9 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Build your own intelligence</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Custom Tools</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Ruang kerja untuk membangun dashboard intelligence dari data monitoring SocioAPI. Gunakan Riset Media Sosial untuk pencarian publik lima platform dan pemeriksaan isu nasional.</p></div><Button onClick={resetForm}><Plus size={15}/>Create Custom Tool</Button></div>

        {creating && <section className="mt-7 rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between"><div><h2 className="text-lg font-bold">{selectedTool ? 'Edit Custom Tool' : 'Create Custom Tool'}</h2><p className="mt-1 text-xs text-muted-foreground">Konfigurasi tool dan pilih hasil monitoring sebagai sumber data.</p></div><Button size="sm" variant="ghost" onClick={() => { setCreating(false); setSelectedTool(null); }}>Cancel</Button></div>
          <div className="mt-5 grid gap-4 md:grid-cols-2"><label className="grid gap-1.5 text-xs font-medium">Tool name<Input value={name} onChange={e => setName(e.target.value)} placeholder="Contoh: Brand Reputation Monitor"/></label><label className="grid gap-1.5 text-xs font-medium">Brand / Topic / Keyword<Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Contoh: SocioScope, kopi, pemilu"/></label><label className="grid gap-1.5 text-xs font-medium">Description<Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Tujuan analisis (opsional)"/></label><label className="grid gap-1.5 text-xs font-medium">Competitor name (optional)<Input value={competitorName} onChange={e => setCompetitorName(e.target.value)} placeholder="Nama kompetitor untuk perbandingan"/></label><label className="grid gap-1.5 text-xs font-medium">Subject type<select value={subjectType} onChange={e => setSubjectType(e.target.value as typeof subjectType)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="brand">My Brand</option><option value="topic">My Topic</option><option value="keyword">My Keyword</option></select></label></div>
          <div className="mt-5"><h3 className="text-sm font-semibold">Live SocioAPI platforms</h3><p className="mt-1 text-xs text-muted-foreground">Pilih platform yang akan dipanggil saat tombol Run dijalankan. Pencarian memakai keyword Custom Tool dan rentang 7 hari terakhir.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(platformLabels).filter(([key]) => key !== 'core').map(([key,label]) => <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-3 text-xs"><input type="checkbox" checked={selectedPlatforms.includes(key)} onChange={e => setSelectedPlatforms(current => e.target.checked ? [...current,key] : current.filter(item => item !== key))} className="h-4 w-4 accent-primary"/><span>{label}</span></label>)}</div></div>
          <div className="mt-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Select saved data sources</h3><div className="flex gap-2"><select value={platformFilter} onChange={e => setPlatformFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-xs"><option value="all">All platforms</option>{Object.entries(platformLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select><span className="text-xs text-muted-foreground">{selectedSources.length} selected</span></div></div>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">{availableSources.length ? availableSources.map(source => <label key={source.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 hover:border-primary/50"><input type="checkbox" checked={selectedSources.includes(source.id)} onChange={e => setSelectedSources(current => e.target.checked ? [...current, source.id] : current.filter(id => id !== source.id))} className="h-4 w-4 accent-primary"/><span className="min-w-0 flex-1"><span className="block text-xs font-semibold">{platformLabels[source.platform] ?? source.platform} · {source.action.replaceAll('_',' ')}</span><span className="mt-1 block truncate text-[11px] text-muted-foreground">{display(asRecord(source.params_json)['keyword'] ?? asRecord(source.params_json)['username'] ?? asRecord(source.params_json)['name'])} · {new Date(source.created_at).toLocaleString('id-ID')}</span></span><span className="text-xs text-muted-foreground">{source.result_count} results</span></label>) : <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Belum ada data monitoring tersimpan yang dapat dipilih. Jalankan pencarian terlebih dahulu.</p>}</div>
          </div>
          <div className="mt-5 flex justify-end"><Button onClick={() => void saveTool()} disabled={saving}>{saving ? <Loader2 className="animate-spin"/> : <Sparkles size={15}/>}Save & Build Dashboard</Button></div>
        </section>}
        {activeTool && <section className="mt-7 rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">{activeTool.subject_type} intelligence</p><h2 className="mt-1 text-xl font-bold">{activeTool.name}</h2><p className="mt-1 text-sm text-muted-foreground">{activeTool.subject} · {activeTool.description}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void runCustomTool(activeTool)} disabled={runLoading}>{runLoading ? <Loader2 className="animate-spin" size={14}/> : <Activity size={14}/>}Run live SocioAPI</Button><Button variant="outline" size="sm" onClick={() => editTool(activeTool)}>Edit tool</Button></div></div>
          {runs.filter(run => run.custom_tool_id === activeTool.id).slice(0,5).length > 0 && <div className="mt-5 rounded-lg border border-border p-4"><h3 className="text-sm font-semibold">Execution history</h3><div className="mt-3 space-y-2">{runs.filter(run => run.custom_tool_id === activeTool.id).slice(0,5).map(run => <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 last:border-0"><div><p className="text-xs font-medium">{run.platforms.map(platform => platformLabels[platform] ?? platform).join(', ')}</p><p className="text-[10px] text-muted-foreground">{new Date(run.created_at).toLocaleString('id-ID')} · {run.total_results} hasil · {Number(run.credits_used || 0).toFixed(2)} kredit</p>{run.error_message && <p className="mt-1 text-[10px] text-destructive">{run.error_message}</p>}</div><span className="rounded-full border border-border px-2 py-1 text-[10px]">{run.status}</span></div>)}</div></div>}<div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="kpi-card"><span className="text-xs text-muted-foreground">Collected results</span><div className="kpi-number">{dashboardTotal.toLocaleString('id-ID')}</div></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Selected searches</span><div className="kpi-number">{dashboardSources.length}</div></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Platforms</span><div className="kpi-number">{platformSummary.length}</div></div></div>
          <section className="mt-6 rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="flex items-center gap-2 text-lg font-bold"><MessagesSquare size={18}/>Data Postingan Real dari SocioAPI</h3><p className="mt-1 text-xs text-muted-foreground">Tabel postingan asli yang sudah tersimpan di database SocioAPI.</p></div>
              <div className="flex items-center gap-2"><span className="rounded-full border border-border px-3 py-1 text-xs">{visibleDashboardItems.length} postingan</span><select aria-label="Filter platform postingan" value={feedPlatformFilter} onChange={event => setFeedPlatformFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs"><option value="all">Semua platform</option>{platformSummary.map(([platform]) => <option key={platform} value={platform}>{platformLabels[platform] ?? platform}</option>)}</select></div>
            </div>
            {visibleDashboardItems.length ? <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead className="bg-secondary/60 text-muted-foreground"><tr>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Tanggal Post</th>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Type</th>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Platform</th>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Akun Sosial Media</th>
                  <th className="min-w-[320px] px-3 py-3 font-semibold">Cuplikan Isi Konten (Caption / Hashtag)</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right font-semibold">Engagement</th>
                </tr></thead>
                <tbody className="divide-y divide-border">{visibleDashboardItems.slice(0,100).map((item,index) => {
                  const author = String(item['author_name'] ?? item['author_username'] ?? item['username'] ?? 'Akun tidak diketahui');
                  const username = typeof (item['author_username'] ?? item['username']) === 'string' ? String(item['author_username'] ?? item['username']) : '';
                  const postText = item['text'] ?? item['caption'] ?? item['title'] ?? item['description'] ?? item['content'] ?? item['message'];
                  const hashtags = Array.isArray(item['hashtags']) ? item['hashtags'].filter((tag): tag is string => typeof tag === 'string').slice(0,8) : [];
                  const textTags = typeof postText === 'string' ? (postText.match(/#[\\p{L}\\p{N}_]+/gu) ?? []).slice(0,8) : [];
                  const tagList = [...new Set([...hashtags, ...textTags])].map(tag => tag.replace(/^#/,''));
                  const postUrl = safePostUrl(item['url'] ?? item['permalink'] ?? item['post_url']);
                  const published = item['published_at'] ?? item['publish_date'] ?? item['created_at'] ?? item['__created_at'];
                  const postType = String(item['post_type'] ?? item['type'] ?? item['media_type'] ?? item['event_type'] ?? 'Post');
                  const likes = Number(item['likes'] ?? item['like_count'] ?? 0) || 0;
                  const comments = Number(item['comments'] ?? item['comment_count'] ?? item['replies'] ?? 0) || 0;
                  const shares = Number(item['shares'] ?? item['share_count'] ?? 0) || 0;
                  const engagement = Number(item['engagement'] ?? 0) || likes + comments + shares;
                  const excerpt = [typeof postText === 'string' ? postText : '', tagList.length ? tagList.map(tag => '#'+tag).join(' ') : ''].filter(Boolean).join(' · ');
                  return <tr key={String(item['__platform']) + ':' + String(item['original_id'] ?? item['id'] ?? index)} className="align-top hover:bg-secondary/30">
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatPostDate(published)}</td>
                    <td className="whitespace-nowrap px-3 py-3 capitalize">{postType.replace(/[_-]/g,' ')}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-medium">{platformLabels[String(item['__platform'])] ?? String(item['__platform'] ?? '—')}</td>
                    <td className="px-3 py-3"><div className="min-w-[130px] font-semibold">{author}</div>{username && <div className="mt-1 text-[10px] text-muted-foreground">@{username.replace(/^@/,'')}</div>}{postUrl && <a href={postUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] text-primary hover:underline">Buka post <ExternalLink size={10}/></a>}</td>
                    <td className="max-w-[480px] px-3 py-3"><p className="line-clamp-3 whitespace-pre-wrap break-words leading-relaxed">{display(excerpt || 'Tidak ada cuplikan konten.')}</p></td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{engagement.toLocaleString('id-ID')}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div> : <div className="mt-5 rounded-lg border border-dashed border-border py-12 text-center"><Database className="mx-auto text-muted-foreground" size={24}/><p className="mt-3 text-sm font-medium">Belum ada postingan tersimpan untuk ditampilkan</p><p className="mt-1 text-xs text-muted-foreground">Jalankan pencarian live SocioAPI dan pastikan hasil berhasil disimpan ke database.</p></div>}
            {visibleDashboardItems.length > 100 && <p className="mt-3 text-center text-xs text-muted-foreground">Menampilkan 100 postingan terbaru dari {visibleDashboardItems.length} hasil.</p>}
          </section>
          <section className="mt-6 rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={18}/>Topic Intelligence</h3><p className="mt-1 text-xs text-muted-foreground">Klaster, tren, hashtag, dan isu dihitung dari {brandAnalysis.total} postingan tersimpan. Tidak ada request SocioAPI tambahan.</p></div><span className="rounded-full border border-border px-3 py-1 text-[10px]">Saved posts only</span></div>
            {!brandAnalysis.total ? <p className="mt-4 rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Belum ada postingan tersimpan untuk dianalisis.</p> : <>
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Klaster percakapan</h4><p className="mt-1 text-[10px] text-muted-foreground">Pengelompokan heuristik berdasarkan kata dominan pada postingan.</p><div className="mt-3 space-y-3">{brandAnalysis.topicClusters.length ? brandAnalysis.topicClusters.map(cluster=><div key={cluster.name} className="rounded-md bg-secondary/50 p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">#{cluster.name}</span><span className="text-[10px] text-muted-foreground">{cluster.count} posting · {cluster.platforms.map(p=>platformLabels[p]??p).join(', ')}</span></div>{cluster.examples.map((example,i)=><p key={i} className="mt-2 line-clamp-2 text-[11px] text-muted-foreground">“{example}”</p>)}</div>) : <p className="text-xs text-muted-foreground">Belum cukup pengulangan kata untuk membentuk klaster.</p>}</div></div>
                <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Hashtag populer</h4><p className="mt-1 text-[10px] text-muted-foreground">Dihitung dari field hashtags dan hashtag dalam teks postingan.</p><div className="mt-3 flex flex-wrap gap-2">{brandAnalysis.topHashtags.length ? brandAnalysis.topHashtags.map(([tag,count])=><span key={tag} className="rounded-full bg-secondary px-3 py-1.5 text-xs">#{tag} <span className="ml-1 text-muted-foreground">{count}</span></span>) : <p className="text-xs text-muted-foreground">Tidak ada hashtag pada postingan tersimpan.</p>}</div></div>
                <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Topik yang meningkat</h4><p className="mt-1 text-[10px] text-muted-foreground">Membandingkan 3 hari terbaru dengan 3 hari sebelumnya berdasarkan tanggal posting.</p><div className="mt-3 space-y-2">{brandAnalysis.risingTopics.length ? brandAnalysis.risingTopics.map(item=><div key={item.term} className="flex items-center justify-between rounded-md bg-secondary/50 p-2"><span className="text-xs font-medium">#{item.term}</span><span className="text-[10px] text-muted-foreground">{item.previous} → {item.recent} · {item.previous ? '+'+item.growth+'%' : 'baru terdeteksi'}</span></div>) : <p className="text-xs text-muted-foreground">Belum ada kenaikan yang memenuhi ambang minimal.</p>}</div></div>
                <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Isu yang meningkat</h4><p className="mt-1 text-[10px] text-muted-foreground">Sinyal kata pemicu, bukan konfirmasi insiden.</p><div className="mt-3 space-y-2">{brandAnalysis.emergingIssues.length ? brandAnalysis.emergingIssues.map(item=><div key={item.issue} className="flex items-center justify-between rounded-md bg-secondary/50 p-2"><span className="text-xs font-medium">{item.issue}</span><span className="text-[10px] text-muted-foreground">{item.previous} → {item.count} sinyal</span></div>) : <p className="text-xs text-muted-foreground">Belum ada isu pemicu yang meningkat.</p>}</div></div>
              </div>
              <p className="mt-4 border-t border-border pt-3 text-[10px] text-muted-foreground">Analisis bersifat heuristik dan dipengaruhi kelengkapan tanggal, bahasa, duplikasi, serta ukuran sampel. Sentimen leksikal adalah estimasi; verifikasi manusia tetap diperlukan.</p>
            </>}
          </section>
          <div className="mt-6"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-bold">AI Brand Intelligence</h3><p className="text-xs text-muted-foreground">Analisis lokal dan Gemini menggunakan data monitoring yang benar-benar tersimpan dari endpoint SocioAPI.</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-border px-3 py-1 text-[10px] text-muted-foreground">Gemini analysis does not call SocioAPI</span><Button size="sm" onClick={() => void runAiAnalysis(activeTool.id)} disabled={aiLoading || dashboardItems.length === 0}>{aiLoading ? <Loader2 className="animate-spin" size={14}/> : <Sparkles size={14}/>}Analisis dengan Gemini</Button></div></div><p className="mb-4 text-[10px] text-muted-foreground">Saat dijalankan, hingga 60 cuplikan postingan dikirim ke Google Gemini Free Tier untuk diproses. Pada tier gratis, Google dapat menggunakan konten yang dikirim untuk meningkatkan produk Google. Jangan gunakan untuk data rahasia atau sensitif.</p>{aiResult && <div className="mb-5 rounded-lg border border-primary/30 bg-primary/5 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Hasil analisis Gemini</h4><span className="text-[10px] text-muted-foreground">{aiResult.model} · {aiResult.analyzed_records} records · {new Date(aiResult.analyzed_at).toLocaleString("id-ID")}</span></div><p className="mt-3 text-sm leading-relaxed">{aiResult.summary}</p><div className="mt-4 grid gap-2 sm:grid-cols-3"><div className="rounded-md bg-background p-3"><p className="text-[10px] text-muted-foreground">Positif</p><p className="text-xl font-bold">{aiResult.sentiment.positive_pct.toFixed(1)}%</p></div><div className="rounded-md bg-background p-3"><p className="text-[10px] text-muted-foreground">Netral</p><p className="text-xl font-bold">{aiResult.sentiment.neutral_pct.toFixed(1)}%</p></div><div className="rounded-md bg-background p-3"><p className="text-[10px] text-muted-foreground">Negatif</p><p className="text-xl font-bold">{aiResult.sentiment.negative_pct.toFixed(1)}%</p></div></div><div className="mt-4 grid gap-4 md:grid-cols-2"><div><h5 className="text-xs font-semibold">Temuan utama</h5><ul className="mt-2 list-disc space-y-1 pl-4 text-xs">{aiResult.key_findings.map((item,index)=><li key={index}>{item}</li>)}</ul></div><div><h5 className="text-xs font-semibold">Topik yang muncul</h5><ul className="mt-2 list-disc space-y-1 pl-4 text-xs">{aiResult.emerging_topics.map((item,index)=><li key={index}>{item}</li>)}</ul></div><div><h5 className="text-xs font-semibold">Risiko / sinyal isu</h5><ul className="mt-2 space-y-2 text-xs">{aiResult.risks.map((risk,index)=><li key={index} className="rounded-md bg-background p-2"><span className="font-semibold uppercase">{risk.level}</span> · {risk.issue}<p className="mt-1 text-muted-foreground">{risk.evidence}</p></li>)}</ul>{aiResult.risks.length===0 && <p className="mt-2 text-xs text-muted-foreground">Tidak ada risiko yang teridentifikasi dari sampel.</p>}</div><div><h5 className="text-xs font-semibold">Rekomendasi</h5><ul className="mt-2 list-disc space-y-1 pl-4 text-xs">{aiResult.recommendations.map((item,index)=><li key={index}>{item}</li>)}</ul></div></div><p className="mt-4 border-t border-border pt-3 text-[10px] text-muted-foreground">{aiResult.confidence_note}</p></div>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="kpi-card"><span className="text-xs text-muted-foreground">Brand reputation score</span><div className="kpi-number">{brandAnalysis.reputation ?? '—'}<span className="ml-1 text-xs font-normal text-muted-foreground">/100</span></div><p className="text-[10px] text-muted-foreground">Indicative sentiment index</p></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Positive sentiment</span><div className="kpi-number">{brandAnalysis.positivePct.toFixed(1)}%</div><p className="text-[10px] text-muted-foreground">{brandAnalysis.sentiments.positive} records</p></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Negative sentiment</span><div className="kpi-number">{brandAnalysis.negativePct.toFixed(1)}%</div><p className="text-[10px] text-muted-foreground">{brandAnalysis.sentiments.negative} records</p></div><div className="kpi-card"><span className="text-xs text-muted-foreground">Crisis signal score</span><div className="kpi-number">{brandAnalysis.crisisScore}<span className="ml-1 text-xs font-normal text-muted-foreground">/100</span></div><p className="text-[10px] text-muted-foreground">{brandAnalysis.crisis.length} flagged records</p></div></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2"><div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Sentiment distribution</h4><div className="mt-4 space-y-3">{(['positive','neutral','negative'] as const).map(key=><div key={key}><div className="mb-1 flex justify-between text-xs capitalize"><span>{key}</span><span>{brandAnalysis.sentiments[key]} · {(key==='positive'?brandAnalysis.positivePct:key==='negative'?brandAnalysis.negativePct:brandAnalysis.neutralPct).toFixed(1)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:`${key==='positive'?brandAnalysis.positivePct:key==='negative'?brandAnalysis.negativePct:brandAnalysis.neutralPct}%`}}/></div></div>)}</div><p className="mt-3 text-[10px] text-muted-foreground">Klasifikasi menggunakan kata/frasa positif dan negatif Bahasa Indonesia & Inggris. Sarkasme, konteks, dan negasi kompleks perlu verifikasi manusia.</p></div>
          <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Trend detection · daily volume</h4>{brandAnalysis.days.length?<div className="mt-4 space-y-2">{brandAnalysis.days.slice(-14).map(([day,count])=><div key={day} className="flex items-center gap-2 text-[10px]"><span className="w-20 shrink-0 text-muted-foreground">{day}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:`${count/trendMax*100}%`}}/></div><span className="w-6 text-right">{count}</span></div>)}</div>:<p className="mt-4 text-xs text-muted-foreground">Belum ada tanggal publikasi yang dapat dianalisis.</p>}<p className="mt-3 text-xs text-muted-foreground">Perubahan volume 7 hari vs 7 hari sebelumnya: {brandAnalysis.trend===null?'Data belum cukup':`${brandAnalysis.trend>0?'+':''}${brandAnalysis.trend}%`}</p></div></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2"><div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Top topics & keywords</h4><div className="mt-3 flex flex-wrap gap-2">{brandAnalysis.topTerms.length?brandAnalysis.topTerms.map(([term,count])=><span key={term} className="rounded-full bg-secondary px-3 py-1 text-xs">#{term} <span className="text-muted-foreground">{count}</span></span>):<p className="text-xs text-muted-foreground">Belum ada kata kunci.</p>}</div></div><div className="rounded-lg border border-border p-4"><h4 className="text-sm font-semibold">Crisis intelligence signals</h4><p className="mt-1 text-xs text-muted-foreground">Deteksi kata pemicu isu, bukan konfirmasi insiden.</p><div className="mt-3 max-h-44 space-y-2 overflow-y-auto">{brandAnalysis.crisis.length?brandAnalysis.crisis.slice(0,8).map((signal,i)=><div key={i} className="rounded-md bg-secondary/50 p-2"><div className="mb-1 flex flex-wrap gap-1">{signal.hits.map(hit=><span key={hit} className="rounded bg-background px-2 py-0.5 text-[10px]">{hit}</span>)}<span className="ml-auto text-[10px] text-muted-foreground">{signal.platform}</span></div><p className="text-xs">{signal.text}</p></div>):<p className="text-xs text-muted-foreground">Tidak ditemukan kata pemicu pada data yang dipilih.</p>}</div></div></div>
          <div className="mt-4 rounded-lg border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold">Competitor Analysis</h4><p className="text-xs text-muted-foreground">{activeTool.analysis_config?.['competitor_name']? `Perbandingan indikatif terhadap ${String(activeTool.analysis_config['competitor_name'])}`:'Tambahkan nama kompetitor saat membuat atau mengedit tool.'}</p></div></div>{activeTool.analysis_config?.['competitor_name']?<div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-md bg-secondary/50 p-3"><p className="text-xs text-muted-foreground">{activeTool.subject}</p><p className="mt-1 text-2xl font-bold">{brandAnalysis.total}</p><p className="text-[10px] text-muted-foreground">records · reputation {brandAnalysis.reputation??'—'}/100</p><p className="mt-1 text-xs">Positive {brandAnalysis.positivePct.toFixed(1)}% · Negative {brandAnalysis.negativePct.toFixed(1)}%</p></div><div className="rounded-md bg-secondary/50 p-3"><p className="text-xs text-muted-foreground">{String(activeTool.analysis_config['competitor_name'])}</p><p className="mt-1 text-2xl font-bold">{competitorAnalysis.total}</p><p className="text-[10px] text-muted-foreground">records · reputation {competitorAnalysis.reputation??'—'}/100</p><p className="mt-1 text-xs">Positive {competitorAnalysis.positivePct.toFixed(1)}% · Negative {competitorAnalysis.negativePct.toFixed(1)}%</p></div></div>:<p className="mt-3 text-xs text-muted-foreground">Untuk hasil kompetitor yang valid, pilih juga data monitoring yang memang dicari menggunakan keyword atau akun kompetitor.</p>}</div>
        </div><div className="mt-5 rounded-lg border border-border p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><BarChart3 size={15}/>Data by platform</h3>{platformSummary.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{platformSummary.map(([key,count]) => <div key={key}><div className="mb-1 flex justify-between text-xs"><span>{platformLabels[key] ?? key}</span><span>{count} postingan</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width: (dashboardTotal ? Math.min(100,count/dashboardTotal*100) : 0) + '%'}}/></div></div>)}</div> : <p className="mt-4 text-xs text-muted-foreground">Belum ada sumber data dipilih.</p>}</div>
        </section>}
        {!creating && !activeTool && <section className="mt-7"><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Wrench size={16}/>Your custom tools</div>{loading ? <div className="flex justify-center py-16 text-sm text-muted-foreground"><Loader2 className="mr-2 animate-spin"/>Loading workspace…</div> : tools.length ? <div className="grid gap-3 md:grid-cols-2">{tools.map(tool => <article key={tool.id} className="rounded-xl border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className="text-[10px] font-semibold uppercase tracking-wider text-primary">{tool.subject_type} intelligence</span><h2 className="mt-1 truncate text-base font-bold">{tool.name}</h2><p className="mt-1 text-xs text-muted-foreground">{tool.subject} · {tool.platforms.length} platforms · {tool.source_search_ids.length} data sources</p><p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{tool.description || 'Custom social intelligence dashboard'}</p></div><div className="flex gap-1"><Button size="icon" variant="ghost" onClick={() => editTool(tool)} aria-label="Edit tool">Edit</Button><Button size="icon" variant="ghost" className="text-destructive" onClick={() => void deleteTool(tool)} aria-label="Delete tool"><Trash2 size={14}/></Button></div></div><Button className="mt-4 w-full" variant="outline" onClick={() => { setAiResult(null); setSelectedTool(tool); setCreating(false); }}>Open dashboard</Button></article>)}<article className="rounded-xl border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className="text-[10px] font-semibold uppercase tracking-wider text-primary">Social profile intelligence</span><h2 className="mt-1 text-base font-bold">Profile Content Analyzer</h2><p className="mt-1 text-xs text-muted-foreground">Ambil dan kelola postingan dari profil TikTok atau Instagram, lalu analisis ide pokok dan pola konten dengan Gemini.</p><p className="mt-2 line-clamp-2 text-xs text-muted-foreground">Kelola dataset profil, sinkronkan postingan, dan lihat hasil analisis berbasis bukti.</p></div><Activity size={18} className="shrink-0 text-primary"/></div><Button asChild className="mt-4 w-full" variant="outline"><Link to="/profile-content-analyzer">Buka Profile Content Analyzer</Link></Button></article><article className="rounded-xl border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className="text-[10px] font-semibold uppercase tracking-wider text-primary">Research workspace</span><h2 className="mt-1 text-base font-bold">Riset & Pemantauan Media Sosial</h2><p className="mt-1 text-xs text-muted-foreground">Pencarian dan pemantauan konten publik melalui Instagram, TikTok, X / Twitter, Threads, dan YouTube.</p><p className="mt-2 line-clamp-2 text-xs text-muted-foreground">Jalankan pencarian SocioAPI, simpan sumber, lalu lakukan analisis konten berbasis bukti.</p></div><Search size={18} className="shrink-0 text-primary"/></div><Button asChild className="mt-4 w-full" variant="outline"><Link to="/custom-tools-research">Buka workspace riset</Link></Button></article></div> : <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center"><Wrench size={28} className="mx-auto text-muted-foreground"/><h2 className="mt-3 text-base font-bold">Start building your intelligence tools</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Create your first tool using existing monitoring searches. Your saved data is reused, so opening a dashboard does not spend new SocioAPI credits.</p><Button className="mt-5" onClick={resetForm}><Plus size={15}/>Create your first tool</Button></div>}</section>}
      </main>
    </div>
  </div>;
}
