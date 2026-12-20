import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { generateDigestTopic } from './digest-generation.functions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Circle, ExternalLink, History, Loader2, RefreshCw, Save, Sparkles } from 'lucide-react';

const db = supabase as any;
type Source = {
  id: string; title: string; article_url: string | null; publisher: string | null;
  domain: string | null; published_at: string | null; body_text: string;
  credibility_tier: string;
};
type Topic = {
  id: string; category_id: string; title: string; summary: string; insight: string;
  editorial_status: string; sources: Source[];
};
type Category = { id: string; name: string; sort_order: number };
type Version = {
  id: string; topic_id: string; version_number: number; status: string;
  summary: string; insight: string; source_ids: string[]; created_at: string;
};
const words = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

export function DigestGenerationWorkspace({ editionId, onContinue, onStatusChange }: {
  editionId: string;
  onContinue: () => void;
  onStatusChange?: (status: 'confirmed' | 'ready') => void;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [summary, setSummary] = useState('');
  const [insight, setInsight] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyTopicId, setBusyTopicId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const allVersions = useMemo(() => [...versions].sort((a,b) => b.version_number-a.version_number), [versions]);
  const selectedTopic = topics.find(topic => topic.id === selectedTopicId) ?? null;
  const selectedVersion = versions.find(version => version.id === selectedVersionId) ?? null;
  const selectedCategory = categories.find(category => category.id === selectedTopic?.category_id);
  const completedCount = topics.filter(topic => {
    const latest = versions.filter(version => version.topic_id === topic.id)
      .sort((a,b) => b.version_number-a.version_number)[0];
    return latest?.status === 'approved';
  }).length;
  const readyToContinue = topics.length > 0 && completedCount === topics.length;

  async function load(preferredTopicId?: string, preferredVersionId?: string) {
    setLoading(true);
    setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
      const [{ data: categoryRows, error: categoryError }, { data: topicRows, error: topicError }, { data: linkRows, error: linkError }, { data: versionRows, error: versionError }] = await Promise.all([
        db.from('digest_categories').select('id,name,sort_order').eq('edition_id', editionId).eq('user_id', auth.user.id).order('sort_order'),
        db.from('digest_topics').select('id,category_id,title,summary,insight,editorial_status').eq('edition_id', editionId).eq('user_id', auth.user.id).order('sort_order'),
        db.from('digest_topic_sources').select('topic_id,article_id,digest_articles!digest_topic_sources_article_owner_fk(id,title,article_url,publisher,domain,published_at,body_text,credibility_tier)').eq('user_id', auth.user.id),
        db.from('digest_generation_versions').select('id,topic_id,version_number,status,summary,insight,source_ids,created_at').eq('edition_id', editionId).eq('user_id', auth.user.id).order('version_number', { ascending: false }),
      ]);
      if (categoryError) throw categoryError;
      if (topicError) throw topicError;
      if (linkError) throw linkError;
      if (versionError) throw versionError;
      const mapped = (topicRows ?? []).map((topic: any) => ({
        ...topic,
        sources: (linkRows ?? []).filter((link: any) => link.topic_id === topic.id).map((link: any) => link.digest_articles).filter(Boolean),
      })) as Topic[];
      const nextVersions = (versionRows ?? []) as Version[];
      setCategories((categoryRows ?? []) as Category[]);
      setTopics(mapped);
      setVersions(nextVersions);
      const nextTopicId = preferredTopicId || selectedTopicId || mapped[0]?.id || '';
      setSelectedTopicId(nextTopicId);
      const topicVersions = nextVersions.filter(version => version.topic_id === nextTopicId);
      const nextVersionId = preferredVersionId || (topicVersions.find(version => version.status === 'draft')?.id ?? topicVersions[0]?.id ?? '');
      setSelectedVersionId(nextVersionId);
      const version = topicVersions.find(item => item.id === nextVersionId);
      const topic = mapped.find(item => item.id === nextTopicId);
      setSummary(version?.summary ?? topic?.summary ?? '');
      setInsight(version?.insight ?? topic?.insight ?? '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat ruang kerja Step 4.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [editionId]);

  function selectTopic(topicId: string) {
    setSelectedTopicId(topicId);
    const topicVersions = allVersions.filter(version => version.topic_id === topicId);
    const version = topicVersions.find(item => item.status === 'draft') ?? topicVersions[0];
    setSelectedVersionId(version?.id ?? '');
    const topic = topics.find(item => item.id === topicId);
    setSummary(version?.summary ?? topic?.summary ?? '');
    setInsight(version?.insight ?? topic?.insight ?? '');
    setFeedback('');
    setError('');
    setNotice('');
  }

  async function generate(topic: Topic) {
    if (busy) return;
    setBusy(true); setBusyTopicId(topic.id); setError(''); setNotice('');
    try {
      const result = await generateDigestTopic({ data: {
        editionId, topicId: topic.id, feedback: feedback.trim() || undefined,
      } });
      onStatusChange?.('confirmed');
      await load(topic.id, result.version.id);
      setNotice('Versi AI #' + result.version.version_number + ' berhasil dibuat. Naskah lama tidak ditimpa; periksa hasilnya sebelum diterapkan atau disetujui.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Generasi AI gagal.');
    } finally {
      setBusy(false); setBusyTopicId('');
    }
  }

  async function saveManual() {
    if (!selectedTopic) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const now = new Date().toISOString();
      const { error: saveError } = await db.from('digest_topics').update({
        summary, insight, editorial_status: 'edited', updated_at: now,
      }).eq('id', selectedTopic.id).eq('edition_id', editionId).eq('user_id', auth.user.id);
      if (saveError) throw saveError;
      if (selectedVersion) {
        const { error: versionError } = await db.from('digest_generation_versions').update({
          summary, insight, status: 'draft', approved_at: null,
        }).eq('id', selectedVersion.id).eq('topic_id', selectedTopic.id).eq('user_id', auth.user.id);
        if (versionError) throw versionError;
        setVersions(current => current.map(version => version.id === selectedVersion.id
          ? { ...version, summary, insight, status: 'draft' }
          : version));
      }
      setTopics(current => current.map(topic => topic.id === selectedTopic.id
        ? { ...topic, summary, insight, editorial_status: 'edited' }
        : topic));
      if (selectedVersion?.status === 'approved') {
        await db.from('digest_editions').update({ status: 'confirmed', generated_at: null, updated_at: now })
          .eq('id', editionId).eq('user_id', auth.user.id);
        onStatusChange?.('confirmed');
      }
      setNotice('Perubahan manual tersimpan. Versi sebelumnya tetap tersedia dan perlu disetujui kembali jika sudah diubah.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Perubahan gagal disimpan.');
    } finally { setBusy(false); }
  }

  async function approve() {
    if (!selectedTopic || !selectedVersion) return;
    if (!window.confirm('Setujui versi ini sebagai naskah final topik?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const now = new Date().toISOString();
      const { error: topicError } = await db.from('digest_topics').update({
        summary, insight, editorial_status: 'confirmed', updated_at: now,
      }).eq('id', selectedTopic.id).eq('edition_id', editionId).eq('user_id', auth.user.id);
      if (topicError) throw topicError;
      const { error: supersedeError } = await db.from('digest_generation_versions').update({
        status: 'superseded',
      }).eq('topic_id', selectedTopic.id).eq('user_id', auth.user.id)
        .in('status', ['approved','applied']).neq('id', selectedVersion.id);
      if (supersedeError) throw supersedeError;
      const { error: versionError } = await db.from('digest_generation_versions').update({
        summary, insight, status: 'approved', approved_at: now,
      }).eq('id', selectedVersion.id).eq('topic_id', selectedTopic.id).eq('user_id', auth.user.id);
      if (versionError) throw versionError;
      const { data: currentVersions, error: currentVersionsError } = await db.from('digest_generation_versions')
        .select('topic_id,version_number,status').eq('edition_id', editionId).eq('user_id', auth.user.id)
        .order('version_number', { ascending: false });
      if (currentVersionsError) throw currentVersionsError;
      const latestByTopic = new Map<string, any>();
      for (const version of currentVersions ?? []) if (!latestByTopic.has(version.topic_id)) latestByTopic.set(version.topic_id, version);
      const allApproved = topics.length > 0 && topics.every(topic => latestByTopic.get(topic.id)?.status === 'approved');
      if (allApproved) {
        const { error: editionError } = await db.from('digest_editions').update({
          status: 'ready', generated_at: now, updated_at: now,
        }).eq('id', editionId).eq('user_id', auth.user.id);
        if (editionError) throw editionError;
        onStatusChange?.('ready');
      } else {
        const { error: editionError } = await db.from('digest_editions').update({
          status: 'confirmed', generated_at: null, updated_at: now,
        }).eq('id', editionId).eq('user_id', auth.user.id);
        if (editionError) throw editionError;
        onStatusChange?.('confirmed');
      }
      setNotice(allApproved ? 'Semua topik sudah disetujui. Step 5 sekarang dapat dibuka.' : 'Topik disetujui. Lanjutkan meninjau topik lainnya.');
      await load(selectedTopic.id, selectedVersion.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Persetujuan gagal disimpan.');
    } finally { setBusy(false); }
  }

  function chooseVersion(versionId: string) {
    const version = versions.find(item => item.id === versionId);
    if (!version) return;
    setSelectedVersionId(version.id);
    setSummary(version.summary);
    setInsight(version.insight);
    setError('');
    setNotice('');
  }

  if (loading) return <section className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Memuat kategori, topik, sumber, dan riwayat versi…</section>;

  return <div className="space-y-5">
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><Sparkles className="h-5 w-5"/><h2 className="text-lg font-semibold">AI Digest Generation</h2></div><p className="mt-1 text-sm text-muted-foreground">Buat Ringkasan dan Insight satu topik dalam satu waktu. Hasil AI menjadi versi draft dan tidak mengganti tulisan lama secara otomatis.</p></div>
        <Badge variant="outline">Executive Brief</Badge>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-muted/40 p-3"><strong className="block text-2xl tabular-nums">{categories.length}</strong><span className="text-xs text-muted-foreground">Kategori</span></div>
        <div className="rounded-lg bg-muted/40 p-3"><strong className="block text-2xl tabular-nums">{topics.length}</strong><span className="text-xs text-muted-foreground">Total topik</span></div>
        <div className="rounded-lg bg-muted/40 p-3"><strong className="block text-2xl tabular-nums">{completedCount}/{topics.length}</strong><span className="text-xs text-muted-foreground">Disetujui</span></div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: topics.length ? (completedCount/topics.length*100)+'%' : '0%' }}/></div>
    </section>

    <div className="grid gap-5 xl:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.65fr)]">
      <aside className="rounded-xl border bg-card p-4">
        <h3 className="font-semibold">Kategori &amp; Topik</h3>
        <p className="mt-1 text-xs text-muted-foreground">Pilih satu topik untuk membuat atau memeriksa naskahnya.</p>
        <div className="mt-4 space-y-4">
          {categories.map(category => {
            const categoryTopics = topics.filter(topic => topic.category_id === category.id);
            return <div key={category.id}>
              <div className="mb-2 flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">{category.name}</h4><span className="text-xs text-muted-foreground">{categoryTopics.filter(topic => versions.some(version => version.topic_id === topic.id && version.status === 'approved')).length}/{categoryTopics.length}</span></div>
              <div className="space-y-2">{categoryTopics.map(topic => {
                const topicVersions = versions.filter(version => version.topic_id === topic.id);
                const approved = topicVersions.some(version => version.status === 'approved');
                const hasDraft = topicVersions.some(version => version.status === 'draft');
                const active = topic.id === selectedTopicId;
                return <button type="button" key={topic.id} onClick={() => selectTopic(topic.id)} className={'w-full rounded-lg border p-3 text-left transition-colors '+(active?'border-primary bg-primary/5':'hover:bg-muted/40')}>
                  <div className="flex items-start gap-2"><span className="mt-0.5 text-muted-foreground">{approved?<CheckCircle2 className="h-4 w-4 text-emerald-600"/>:<Circle className="h-4 w-4"/>}</span><span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{topic.title}</span><span className="mt-1 block text-xs text-muted-foreground">{topic.sources.length} sumber · {topicVersions.length} versi</span></span><Badge variant={approved?'default':hasDraft?'secondary':'outline'}>{approved?'Disetujui':hasDraft?'Periksa':'Belum dibuat'}</Badge></div>
                </button>;
              })}</div>
            </div>;
          })}
        </div>
      </aside>

      <section className="min-w-0 space-y-4">
        {!selectedTopic ? <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Belum ada topik pada TOC. Selesaikan Step 3 terlebih dahulu.</div> : <>
          <div className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{selectedCategory?.name ?? 'Kategori'}</p><h3 className="mt-1 text-lg font-semibold">{selectedTopic.title}</h3><p className="mt-1 text-xs text-muted-foreground">{selectedTopic.sources.length} sumber terhubung</p></div><Badge variant={selectedTopic.sources.some(source=>source.credibility_tier==='tier_1')?'default':'destructive'}>{selectedTopic.sources.some(source=>source.credibility_tier==='tier_1')?'Tier 1 tersedia':'Perlu sumber Tier 1'}</Badge></div>
            <div className="mt-4 rounded-lg border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">Sumber Berita</h4><span className="text-xs text-muted-foreground">Ditampilkan lengkap sesuai Step 3</span></div>
              <div className="mt-3 space-y-3">{selectedTopic.sources.map((source,index)=><article key={source.id} className="rounded-md border bg-background p-3">
                <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">Sumber {index+1}</span><Badge variant={source.credibility_tier==='tier_1'?'default':'secondary'}>{source.credibility_tier==='tier_1'?'Tier 1':source.credibility_tier}</Badge><Badge variant={source.body_text?.trim().length>=250?'outline':'destructive'}>{source.body_text?.trim().length>=250?'Konten tersedia':'Konten belum cukup'}</Badge></div>
                <p className="mt-2 text-sm font-medium">{source.title}</p><p className="mt-1 text-xs text-muted-foreground">{source.publisher||source.domain||'Media tidak diketahui'} · {source.published_at?new Date(source.published_at).toLocaleDateString('id-ID'):'Tanggal tidak tersedia'}</p>
                {source.article_url&&<a className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline" href={source.article_url} target="_blank" rel="noreferrer">Buka artikel <ExternalLink className="h-3 w-3"/></a>}
                {source.body_text&&<details className="mt-2"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">Lihat teks sumber</summary><p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{source.body_text}</p></details>}
              </article>)}</div>
            </div>
            <label className="mt-4 block text-sm font-medium">Arahan khusus untuk topik ini (opsional)</label>
            <textarea value={feedback} onChange={event=>setFeedback(event.target.value)} rows={2} maxLength={4000} className="mt-1 w-full rounded-md border bg-background p-3 text-sm" placeholder="Contoh: tekankan implikasi terhadap kebijakan fiskal dan risiko jangka pendek…"/>
            <Button className="mt-3" onClick={()=>void generate(selectedTopic)} disabled={busy||!selectedTopic.sources.some(source=>source.credibility_tier==='tier_1'&&source.body_text?.trim().length>=250)}>
              {busy&&busyTopicId===selectedTopic.id?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Sparkles className="mr-2 h-4 w-4"/>}
              {versions.some(version=>version.topic_id===selectedTopic.id)?'Buat Versi AI Baru':'Buat Ringkasan + Insight'}
            </Button>
          </div>

          <div className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-semibold">Hasil Penulisan</h4><p className="mt-1 text-xs text-muted-foreground">Ringkasan 150–250 kata · Insight 100–150 kata</p></div>
              {versions.filter(version=>version.topic_id===selectedTopic.id).length>0&&<div className="flex items-center gap-2"><History className="h-4 w-4 text-muted-foreground"/><select aria-label="Pilih versi hasil AI" value={selectedVersionId} onChange={event=>chooseVersion(event.target.value)} className="h-9 max-w-52 rounded-md border bg-background px-2 text-xs">{versions.filter(version=>version.topic_id===selectedTopic.id).map(version=><option key={version.id} value={version.id}>Versi {version.version_number} · {version.status}</option>)}</select></div>}
            </div>
            <div className="mt-4 space-y-4">
              <div><div className="mb-1 flex items-center justify-between"><label className="text-sm font-semibold">A. Ringkasan</label><span className="text-xs text-muted-foreground">{words(summary)} kata</span></div><textarea value={summary} onChange={event=>setSummary(event.target.value)} rows={7} className="w-full rounded-md border bg-background p-3 text-sm leading-relaxed" placeholder="Ringkasan fakta dan perkembangan utama akan muncul di sini…"/></div>
              <div><div className="mb-1 flex items-center justify-between"><label className="text-sm font-semibold">B. Insight</label><span className="text-xs text-muted-foreground">{words(insight)} kata</span></div><textarea value={insight} onChange={event=>setInsight(event.target.value)} rows={5} className="w-full rounded-md border bg-background p-3 text-sm leading-relaxed" placeholder="Insight mengenai implikasi, risiko, peluang, dan hal yang perlu dipantau…"/></div>
            </div>
            {selectedVersion&&<div className="mt-3 rounded-md bg-muted/30 p-3 text-xs text-muted-foreground">Versi {selectedVersion.version_number} · dibuat {new Date(selectedVersion.created_at).toLocaleString('id-ID')} · {selectedVersion.source_ids.length} referensi sumber</div>}
            {selectedVersion&&<div className="mt-3 rounded-lg border p-3"><h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Referensi yang digunakan AI</h5><div className="mt-2 space-y-2">{selectedVersion.source_ids.map(sourceId=>selectedTopic.sources.find(source=>source.id===sourceId)).filter(Boolean).map(source=><div key={source!.id} className="text-xs"><span className="font-medium">{source!.publisher||source!.domain||'Media'} — {source!.title}</span>{source!.article_url&&<a className="ml-2 inline-flex items-center gap-1 text-primary underline" href={source!.article_url} target="_blank" rel="noreferrer">Buka <ExternalLink className="h-3 w-3"/></a>}</div>)}</div></div>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" onClick={()=>void saveManual()} disabled={busy||!selectedTopic}><Save className="mr-2 h-4 w-4"/>Simpan Perubahan</Button>
              <Button onClick={()=>void approve()} disabled={busy||!selectedVersion||selectedVersion.status==='approved'||!summary.trim()||!insight.trim()}><CheckCircle2 className="mr-2 h-4 w-4"/>Setujui Topik</Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Regenerasi membuat versi draft baru. Naskah saat ini tidak berubah sampai kamu menyimpan atau menyetujui versi yang dipilih.</p>
          </div>
        </>}
      </section>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{completedCount} dari {topics.length} topik sudah disetujui.</p>
      <Button onClick={onContinue} disabled={!readyToContinue||busy}>Lanjut ke Step 5</Button>
    </div>
    {notice&&<div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {error&&<div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
  </div>;
}
