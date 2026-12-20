import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { generateDigestTocSuggestions } from './digest-toc.functions';
import { fetchDigestArticle } from './digest-builder.functions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { CheckCircle2, Circle, GripVertical, Plus, RefreshCw, Sparkles, Trash2, ExternalLink, AlertTriangle, Merge, Split } from 'lucide-react';

const db = supabase as any;
const MASTER_CATEGORIES = [
  'Politik Nasional',
  'Hukum & Regulasi',
  'Ekonomi Nasional',
  'Investasi & Korporasi',
  'Energi & Komoditas',
  'Sosial',
  'Internasional',
] as const;

type Article = {
  id: string;
  title: string;
  article_url: string | null;
  publisher: string | null;
  domain: string | null;
  published_at: string | null;
  body_text: string;
  credibility_tier: string;
  source_type: string;
};
type Topic = {
  id: string;
  category_id: string;
  title: string;
  summary: string;
  insight: string;
  sort_order: number;
  ai_key: string | null;
  origin: string;
  user_modified_at: string | null;
  sources: Article[];
};
type Category = {
  id: string;
  name: string;
  sort_order: number;
  ai_key: string | null;
  origin: string;
  user_modified_at: string | null;
  topics: Topic[];
};
type Suggestions = {
  categories: Array<{
    categoryName: string;
    categoryKey: string;
    topics: Array<{ title: string; topicKey: string; articleIds: string[] }>;
  }>;
  unassignedArticleIds: string[];
  articleCount: number;
  assignedArticleCount: number;
};

function slug(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140);
}

function publisherKey(value: string) {
  return value.toLowerCase().replace(/\.(co\.id|com|id)$/g, '').replace(/com$/g, '').replace(/[^a-z0-9]/g, '');
}

export function DigestTocEditor({ editionId, onChanged, onConfirmed, onPrevious }: {
  editionId: string;
  onChanged: () => Promise<void>;
  onConfirmed: () => void;
  onPrevious?: () => void;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const [runId, setRunId] = useState('');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newTopics, setNewTopics] = useState<Record<string, string>>({});
  const [sourceChoices, setSourceChoices] = useState<Record<string, string>>({});
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [dragCategoryId, setDragCategoryId] = useState('');
  const [dragTopicId, setDragTopicId] = useState('');

  const allTopics = useMemo(() => categories.flatMap(category => category.topics), [categories]);
  const linkedArticleIds = useMemo(() => new Set(allTopics.flatMap(topic => topic.sources.map(source => source.id))), [allTopics]);
  const unlinkedArticles = useMemo(() => articles.filter(article => !linkedArticleIds.has(article.id)), [articles, linkedArticleIds]);
  const nonEmptyCategories = categories.filter(category => category.topics.length > 0);
  const topicCount = nonEmptyCategories.reduce((sum, category) => sum + category.topics.length, 0);
  const tier1Count = allTopics.filter(topic => topic.sources.some(source => source.credibility_tier === 'tier_1')).length;
  const sourceCount = allTopics.reduce((sum, topic) => sum + topic.sources.length, 0);
  const ready = nonEmptyCategories.length >= 3
    && nonEmptyCategories.every(category => category.topics.length > 0)
    && allTopics.length > 0
    && allTopics.every(topic => topic.sources.length > 0 && topic.sources.some(source => source.credibility_tier === 'tier_1'));

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const [{ data: categoryRows, error: categoryError }, { data: topicRows, error: topicError }, { data: intakeRows, error: intakeError }, { data: googleRows, error: googleError }, { data: exclusionRows, error: exclusionError }, { data: runs, error: runError }] = await Promise.all([
        db.from('digest_categories').select('*').eq('edition_id', editionId).eq('user_id', auth.user.id).order('sort_order'),
        db.from('digest_topics').select('*').eq('edition_id', editionId).eq('user_id', auth.user.id).order('sort_order'),
        db.from('digest_article_intake').select('article_id').eq('edition_id', editionId).eq('user_id', auth.user.id).in('status', ['success','needs_review']).not('article_id','is',null),
        db.from('digest_google_news_articles').select('imported_article_id').eq('edition_id', editionId).eq('user_id', auth.user.id).not('imported_article_id','is',null),
        db.from('digest_toc_exclusions').select('entity_type,entity_key').eq('edition_id', editionId).eq('user_id', auth.user.id),
        db.from('digest_toc_runs').select('id,status,suggestions,error_message,created_at').eq('edition_id', editionId).eq('user_id', auth.user.id).order('created_at', { ascending: false }).limit(10),
      ]);
      if (categoryError) throw categoryError;
      if (topicError) throw topicError;
      if (intakeError) throw intakeError;
      if (googleError) throw googleError;
      if (exclusionError) throw exclusionError;
      if (runError) throw runError;

      const topicIds = (topicRows ?? []).map((row: any) => row.id);
      const { data: links, error: linkError } = topicIds.length
        ? await db.from('digest_topic_sources').select('topic_id,article_id').eq('user_id', auth.user.id).in('topic_id', topicIds)
        : { data: [], error: null };
      if (linkError) throw linkError;
      const ids = [...new Set([
        ...(intakeRows ?? []).map((row: any) => row.article_id),
        ...(googleRows ?? []).map((row: any) => row.imported_article_id),
        ...(links ?? []).map((row: any) => row.article_id),
      ].filter((id): id is string => typeof id === 'string'))];
      const { data: articleRows, error: articleError } = ids.length
        ? await db.from('digest_articles').select('id,title,article_url,publisher,domain,published_at,body_text,credibility_tier,source_type').eq('user_id', auth.user.id).in('id', ids)
        : { data: [], error: null };
      if (articleError) throw articleError;

      const articleList = (articleRows ?? []) as Article[];
      const mappedCategories = (categoryRows ?? []).map((category: any) => ({
        ...category,
        topics: (topicRows ?? []).filter((topic: any) => topic.category_id === category.id).map((topic: any) => ({
          ...topic,
          sources: (links ?? []).filter((link: any) => link.topic_id === topic.id)
            .map((link: any) => articleList.find(article => article.id === link.article_id)).filter(Boolean),
        })),
      })) as Category[];
      setCategories(mappedCategories);
      setArticles(articleList);
      setExcluded(new Set((exclusionRows ?? []).map((row: any) => row.entity_type + ':' + row.entity_key)));
      const latest = (runs ?? []).find((run: any) => run.status === 'succeeded' && run.suggestions);
      if (latest?.status === 'succeeded' && latest.suggestions) {
        setSuggestions(latest.suggestions as Suggestions);
        setRunId(latest.id);
      } else {
        setSuggestions(null);
        setRunId('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat TOC.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [editionId]);

  async function markEditionDraft() {
    const { data: auth } = await supabase.auth.getUser();
    const { error: updateError } = await db.from('digest_editions').update({
      status: 'draft', editorial_confirmed_at: null, updated_at: new Date().toISOString(),
    }).eq('id', editionId).eq('user_id', auth.user?.id);
    if (updateError) throw updateError;
  }

  async function renameCategory(category: Category, nextName: string) {
    if (!MASTER_CATEGORIES.includes(nextName as any)) {
      setError('Nama kategori harus dipilih dari tujuh kategori master.');
      return;
    }
    if (categories.some(item => item.id !== category.id && slug(item.name) === slug(nextName))) {
      setError('Kategori ' + nextName + ' sudah tersedia dalam TOC.');
      return;
    }
    try {
      await markEdited('digest_categories', category.id, { name: nextName, ai_key: slug(nextName) });
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah kategori.');
    }
  }

  async function markEdited(table: 'digest_categories' | 'digest_topics', id: string, values: Record<string, unknown>) {
    await markEditionDraft();
    const { error: updateError } = await db.from(table).update({
      ...values,
      origin: 'manual',
      user_modified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', id);
    if (updateError) throw updateError;
    await load();
    await onChanged();
  }

  async function addCategory() {
    await markEditionDraft();
    if (!newCategory || !MASTER_CATEGORIES.includes(newCategory as any)) return;
    setBusy(true); setError('');
    try {
      if (categories.some(category => slug(category.name) === slug(newCategory))) throw new Error('Kategori tersebut sudah ada.');
      const { data: auth } = await supabase.auth.getUser();
      const { error: insertError } = await db.from('digest_categories').insert({
        edition_id: editionId, user_id: auth.user?.id, name: newCategory,
        ai_key: slug(newCategory), origin: 'manual', sort_order: categories.length + 1,
        user_modified_at: new Date().toISOString(),
      });
      if (insertError) throw insertError;
      setNewCategory('');
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menambah kategori.'); }
    finally { setBusy(false); }
  }

  async function addTopic(category: Category) {
    await markEditionDraft();
    const title = (newTopics[category.id] ?? '').trim();
    if (!title) return;
    setBusy(true); setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const { error: insertError } = await db.from('digest_topics').insert({
        edition_id: editionId, category_id: category.id, user_id: auth.user?.id,
        title, ai_key: slug(category.name + '-' + title), sort_order: category.topics.length + 1, origin: 'manual',
        user_modified_at: new Date().toISOString(),
      });
      if (insertError) throw insertError;
      setNewTopics(current => ({ ...current, [category.id]: '' }));
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menambah topik.'); }
    finally { setBusy(false); }
  }

  async function runAi() {
    if (!articles.length) { setError('Belum ada bahan di Article Pool. Selesaikan Step 1 atau impor pilihan Step 2 terlebih dahulu.'); return; }
    if (!window.confirm('Jalankan AI untuk menganalisis ' + articles.length + ' bahan dan menyusun saran TOC?')) return;
    setBusy(true); setError(''); setNotice('Gemini sedang menganalisis bahan Step 1 dan Step 2. Struktur manual tidak akan ditimpa.');
    try {
      const result = await generateDigestTocSuggestions({ data: { editionId } });
      setSuggestions(result.suggestions as Suggestions);
      setRunId(result.runId);
      setNotice('Draft saran TOC berhasil dibuat. Periksa hasilnya, lalu pilih Terapkan saran AI. Perubahan manual yang sudah ada tetap dipertahankan.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Analisis TOC gagal.');
      setNotice('');
    } finally { setBusy(false); }
  }

  async function recordExclusion(type: 'article' | 'topic' | 'category', key: string) {
    if (!key) return;
    const { data: auth } = await supabase.auth.getUser();
    const { error: insertError } = await db.from('digest_toc_exclusions').upsert({
      edition_id: editionId, user_id: auth.user?.id, entity_type: type, entity_key: key,
    }, { onConflict: 'edition_id,user_id,entity_type,entity_key' });
    if (insertError) throw insertError;
    setExcluded(current => new Set([...current, type + ':' + key]));
  }

  async function applySuggestions() {
    await markEditionDraft();
    if (!suggestions || !runId) return;
    setBusy(true); setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Sesi login tidak ditemukan.');
      const excludedNow = new Set(excluded);
      const workingCategories = categories.map(category => ({ ...category, topics: [...category.topics] }));
      const proposedCategoryKeys = new Set(suggestions.categories.map(category => category.categoryKey));
      const emptyCategories = workingCategories.filter(category => category.topics.length === 0 && !proposedCategoryKeys.has(category.ai_key || slug(category.name)));
      for (const category of emptyCategories) {
        await recordExclusion('category', category.ai_key || slug(category.name));
        const { error: deleteError } = await db.from('digest_categories').delete().eq('id', category.id).eq('user_id', userId);
        if (deleteError) throw deleteError;
      }

      let addedTopics = 0;
      let addedSources = 0;
      for (const suggestion of suggestions.categories) {
        const categoryKey = suggestion.categoryKey;
        if (excludedNow.has('category:' + categoryKey)) continue;
        let category = workingCategories.find(item => item.ai_key === categoryKey || slug(item.name) === slug(suggestion.categoryName));
        let createdCategory = false;
        if (!category) {
          const { data, error: insertError } = await db.from('digest_categories').insert({
            edition_id: editionId, user_id: userId, name: suggestion.categoryName,
            ai_key: categoryKey, origin: 'ai', sort_order: workingCategories.length + 1,
          }).select('*').single();
          if (insertError) throw insertError;
          category = { ...data, topics: [] } as Category;
          workingCategories.push(category);
          createdCategory = true;
        } else if (!category.ai_key) {
          const { error: keyError } = await db.from('digest_categories').update({ ai_key: categoryKey }).eq('id', category.id);
          if (keyError) throw keyError;
          category.ai_key = categoryKey;
        }

        for (const topicSuggestion of suggestion.topics) {
          if (excludedNow.has('topic:' + topicSuggestion.topicKey)) continue;
          let topic = workingCategories.flatMap(item => item.topics).find(item => item.ai_key === topicSuggestion.topicKey || (slug(item.title) === slug(topicSuggestion.title) && item.category_id === category?.id));
          const candidateArticleIds = topicSuggestion.articleIds.filter(articleId =>
            !excludedNow.has('article:' + articleId)
            && !workingCategories.some(item => item.topics.some(existing => existing.sources.some(source => source.id === articleId))),
          );
          if (!topic && candidateArticleIds.length === 0) continue;
          if (!topic) {
            const { data, error: insertError } = await db.from('digest_topics').insert({
              edition_id: editionId, category_id: category.id, user_id: userId,
              title: topicSuggestion.title, ai_key: topicSuggestion.topicKey, origin: 'ai',
              sort_order: category.topics.length + 1,
            }).select('*').single();
            if (insertError) throw insertError;
            topic = { ...data, sources: [] } as Topic;
            category.topics.push(topic);
            addedTopics++;
          } else if (!topic.ai_key) {
            const { error: keyError } = await db.from('digest_topics').update({ ai_key: topicSuggestion.topicKey }).eq('id', topic.id);
            if (keyError) throw keyError;
            topic.ai_key = topicSuggestion.topicKey;
          }
          for (const articleId of candidateArticleIds) {
            const { error: linkError } = await db.from('digest_topic_sources').insert({
              topic_id: topic.id, article_id: articleId, user_id: userId,
              source_role: 'supporting', sort_order: topic.sources.length + 1,
            });
            if (linkError) throw linkError;
            const source = articles.find(item => item.id === articleId);
            if (source) topic.sources.push(source);
            addedSources++;
          }
        }
        if (createdCategory && category.topics.length === 0) {
          const { error: deleteError } = await db.from('digest_categories').delete().eq('id', category.id).eq('user_id', userId);
          if (deleteError) throw deleteError;
          workingCategories.splice(workingCategories.findIndex(item => item.id === category?.id), 1);
        }
      }
      setNotice('Saran diterapkan tanpa menimpa perubahan manual. Topik baru: ' + addedTopics + '; sumber baru: ' + addedSources + '.');
      await load(); await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menerapkan saran TOC.');
    } finally { setBusy(false); }
  }

  async function extractSource(article: Article) {
    if (!article.article_url) return;
    if (!window.confirm('Ambil isi artikel dari sumber asli menggunakan Firecrawl? Pengambilan ini dapat menggunakan kuota Firecrawl.')) return;
    setBusy(true); setError(''); setNotice('Mengambil isi artikel dari penerbit asli…');
    try {
      const extracted = await fetchDigestArticle({ data: { url: article.article_url } });
      const finalUrl = extracted.url || article.article_url;
      let domain: string | null = null;
      try { domain = new URL(finalUrl).hostname.replace(/^www\./, '').toLowerCase(); } catch { /* retain existing domain */ }
      const { data: registry } = await db.from('digest_source_domains').select('id,domain,publisher_name,credibility_tier,scope').eq('is_active', true);
      const matched = (registry ?? []).find((row: any) => row.scope === 'national' && domain && (domain === row.domain || domain.endsWith('.' + row.domain)))
        ?? (registry ?? []).find((row: any) => row.scope === 'national' && extracted.publisher && publisherKey(String(row.publisher_name)) === publisherKey(extracted.publisher));
      const { error: updateError } = await db.from('digest_articles').update({
        title: extracted.title || article.title,
        article_url: finalUrl,
        publisher: extracted.publisher || article.publisher,
        domain: domain || article.domain,
        published_at: extracted.publishedAt || article.published_at,
        image_url: extracted.imageUrl || null,
        body_text: extracted.content,
        credibility_tier: matched?.credibility_tier ?? 'unverified',
        domain_registry_id: matched?.id ?? null,
        updated_at: new Date().toISOString(),
      }).eq('id', article.id);
      if (updateError) throw updateError;
      setNotice('Konten artikel berhasil diambil. ' + extracted.content.length.toLocaleString('id-ID') + ' karakter.');
      await load(); await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ekstraksi artikel gagal.');
      setNotice('');
    } finally { setBusy(false); }
  }

  async function removeSource(topic: Topic, article: Article) {
    if (!window.confirm('Keluarkan sumber ini dari TOC? Artikel tetap tersimpan di Article Pool.')) return;
    await markEditionDraft();
    setBusy(true);
    try {
      await recordExclusion('article', article.id);
      const { error: deleteError } = await db.from('digest_topic_sources').delete().eq('topic_id', topic.id).eq('article_id', article.id);
      if (deleteError) throw deleteError;
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal mengeluarkan sumber.'); }
    finally { setBusy(false); }
  }

  async function addSource(topic: Topic) {
    await markEditionDraft();
    const articleId = sourceChoices[topic.id];
    if (!articleId) return;
    setBusy(true); setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      await db.from('digest_toc_exclusions').delete().eq('edition_id', editionId).eq('user_id', auth.user?.id).eq('entity_type', 'article').eq('entity_key', articleId);
      const { error: insertError } = await db.from('digest_topic_sources').upsert({
        topic_id: topic.id, article_id: articleId, user_id: auth.user?.id,
        source_role: 'supporting', sort_order: topic.sources.length + 1,
      }, { onConflict: 'topic_id,article_id' });
      if (insertError) throw insertError;
      setExcluded(current => { const next = new Set(current); next.delete('article:' + articleId); return next; });
      setSourceChoices(current => ({ ...current, [topic.id]: '' }));
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menambahkan sumber.'); }
    finally { setBusy(false); }
  }

  async function moveSource(article: Article, targetTopicId: string) {
    if (!targetTopicId) return;
    await markEditionDraft();
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const { error: deleteError } = await db.from('digest_topic_sources').delete().eq('article_id', article.id).eq('user_id', auth.user?.id);
      if (deleteError) throw deleteError;
      const target = allTopics.find(topic => topic.id === targetTopicId);
      const { error: insertError } = await db.from('digest_topic_sources').insert({
        topic_id: targetTopicId, article_id: article.id, user_id: auth.user?.id,
        source_role: 'supporting', sort_order: (target?.sources.length ?? 0) + 1,
      });
      if (insertError) throw insertError;
      await db.from('digest_toc_exclusions').delete().eq('edition_id', editionId).eq('user_id', auth.user?.id).eq('entity_type', 'article').eq('entity_key', article.id);
      setExcluded(current => { const next = new Set(current); next.delete('article:' + article.id); return next; });
      await onChanged(); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memindahkan sumber.'); }
    finally { setBusy(false); }
  }

  async function deleteTopic(topic: Topic) {
    if (!window.confirm('Hapus Topik Ide Pokok ini beserta tautan sumbernya dari TOC? Artikel tetap berada di Article Pool.')) return;
    await markEditionDraft();
    setBusy(true);
    try {
      await recordExclusion('topic', topic.ai_key || slug((categories.find(category => category.id === topic.category_id)?.name ?? '') + '-' + topic.title));
      const { error: deleteError } = await db.from('digest_topics').delete().eq('id', topic.id);
      if (deleteError) throw deleteError;
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menghapus topik.'); }
    finally { setBusy(false); }
  }

  async function deleteCategory(category: Category) {
    if (!window.confirm('Hapus kategori ini beserta topik dan tautan sumbernya dari TOC? Artikel tetap berada di Article Pool.')) return;
    await markEditionDraft();
    setBusy(true);
    try {
      await recordExclusion('category', category.ai_key || slug(category.name));
      for (const topic of category.topics) {
        await recordExclusion('topic', topic.ai_key || slug(category.name + '-' + topic.title));
      }
      const { error: deleteError } = await db.from('digest_categories').delete().eq('id', category.id);
      if (deleteError) throw deleteError;
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menghapus kategori.'); }
    finally { setBusy(false); }
  }

  async function reorderCategories(sourceId: string, targetId: string) {
    await markEditionDraft();
    if (!sourceId || !targetId || sourceId === targetId) return;
    const next = [...categories];
    const from = next.findIndex(item => item.id === sourceId);
    const to = next.findIndex(item => item.id === targetId);
    if (from < 0 || to < 0) return;
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setBusy(true);
    try {
      for (const [index, category] of next.entries()) {
        const { error: updateError } = await db.from('digest_categories').update({ sort_order: index + 1, origin: 'manual', user_modified_at: new Date().toISOString() }).eq('id', category.id);
        if (updateError) throw updateError;
      }
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal mengubah urutan kategori.'); }
    finally { setBusy(false); }
  }

  async function reorderTopics(category: Category, sourceId: string, targetId: string) {
    await markEditionDraft();
    if (!sourceId || !targetId || sourceId === targetId) return;
    const next = [...category.topics];
    const from = next.findIndex(item => item.id === sourceId);
    const to = next.findIndex(item => item.id === targetId);
    if (from < 0 || to < 0) return;
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setBusy(true);
    try {
      for (const [index, topic] of next.entries()) {
        const { error: updateError } = await db.from('digest_topics').update({ sort_order: index + 1, origin: 'manual', user_modified_at: new Date().toISOString() }).eq('id', topic.id);
        if (updateError) throw updateError;
      }
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal mengubah urutan topik.'); }
    finally { setBusy(false); }
  }

  async function mergeSelectedTopics() {
    if (selectedTopicIds.length < 2) return;
    const target = allTopics.find(topic => topic.id === selectedTopicIds[0]);
    if (!target) return;
    const title = window.prompt('Judul Topik Ide Pokok hasil penggabungan:', target.title);
    if (!title?.trim()) return;
    await markEditionDraft();
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      for (const topicId of selectedTopicIds.slice(1)) {
        const source = allTopics.find(topic => topic.id === topicId);
        if (!source) continue;
        await recordExclusion('topic', source.ai_key || slug((categories.find(category => category.id === source.category_id)?.name ?? '') + '-' + source.title));
        for (const article of source.sources) {
          const exists = target.sources.some(item => item.id === article.id);
          if (!exists) {
            const { error: linkError } = await db.from('digest_topic_sources').upsert({
              topic_id: target.id, article_id: article.id, user_id: auth.user?.id,
              source_role: 'supporting', sort_order: target.sources.length + 1,
            }, { onConflict: 'topic_id,article_id' });
            if (linkError) throw linkError;
          }
        }
        const { error: deleteError } = await db.from('digest_topics').delete().eq('id', source.id);
        if (deleteError) throw deleteError;
      }
      await markEdited('digest_topics', target.id, { title: title.trim() });
      setSelectedTopicIds([]);
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menggabungkan topik.'); }
    finally { setBusy(false); }
  }

  async function splitSelectedSources(topic: Topic) {
    const chosen = topic.sources.filter(source => selectedSourceIds.includes(source.id));
    if (!chosen.length || chosen.length >= topic.sources.length) return;
    const title = window.prompt('Judul untuk Topik Ide Pokok baru:');
    if (!title?.trim()) return;
    await markEditionDraft();
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const category = categories.find(item => item.id === topic.category_id);
      const { data: newRow, error: insertError } = await db.from('digest_topics').insert({
        edition_id: editionId, category_id: topic.category_id, user_id: auth.user?.id,
        title: title.trim(), ai_key: slug((category?.name ?? '') + '-' + title.trim()), sort_order: (category?.topics.length ?? 0) + 1,
        origin: 'manual', user_modified_at: new Date().toISOString(),
      }).select('id').single();
      if (insertError) throw insertError;
      for (const article of chosen) {
        const { error: updateError } = await db.from('digest_topic_sources').update({ topic_id: newRow.id }).eq('topic_id', topic.id).eq('article_id', article.id);
        if (updateError) throw updateError;
      }
      await markEdited('digest_topics', topic.id, { title: topic.title });
      setSelectedSourceIds([]);
      await load(); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal memecah topik.'); }
    finally { setBusy(false); }
  }

  async function confirmToc() {
    if (!ready) { setError('TOC belum memenuhi syarat: minimal tiga kategori terisi, setiap topik memiliki sumber, dan setiap topik minimal satu sumber Tier 1.'); return; }
    setBusy(true); setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      const emptyCategories = categories.filter(category => category.topics.length === 0);
      for (const category of emptyCategories) await recordExclusion('category', category.ai_key || slug(category.name));
      if (emptyCategories.length) {
        const { error: cleanupError } = await db.from('digest_categories').delete().in('id', emptyCategories.map(category => category.id)).eq('user_id', userId);
        if (cleanupError) throw cleanupError;
      }
      const now = new Date().toISOString();
      const { error: updateError } = await db.from('digest_editions').update({
        status: 'confirmed', editorial_confirmed_at: now, updated_at: now,
      }).eq('id', editionId).eq('user_id', auth.user?.id);
      if (updateError) throw updateError;
      setNotice('TOC dikonfirmasi. Step 4 sekarang dapat digunakan untuk penulisan Ringkasan dan Insight.');
      onConfirmed();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal mengonfirmasi TOC.'); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="mx-auto max-w-[1200px] rounded-xl border bg-white p-8 text-center text-sm text-slate-500 shadow-sm">Memuat TOC dan bahan artikel…</div>;

  const progress = 60;
  return <div className="min-h-full bg-[#f4f7fb] text-slate-800">
    <div className="mx-auto max-w-[1200px] space-y-5 px-4 pb-10 pt-5 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-3 text-sm text-slate-500">
        <span className="h-4 w-px bg-slate-300"/>
        <span>Daily Digest</span><span className="text-slate-300">›</span><span className="font-medium text-slate-800">Buat Digest</span>
      </nav>
      <header>
        <h1 className="mb-5 text-2xl font-bold tracking-tight text-[#0f56a3] sm:text-[28px]">Daily Executive Digest Builder</h1>
        <section className="rounded-xl border border-slate-200/80 bg-white px-5 py-5 shadow-sm sm:px-6">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900 sm:text-[15px]">Step 3/5: TOC Builder &amp; Mapping</h2><span className="text-xs text-slate-500">{progress}%</span></div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#0f56a3] transition-all duration-500" style={{width: progress+'%'}} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}/></div>
        </section>
      </header>

      <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 rounded-xl border border-slate-200 p-4 sm:p-6">
          <h2 className="mb-1.5 text-[15px] font-bold text-slate-900 sm:text-base">TOC Builder &amp; Reorder — Daily Digest {new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h2>
          <p className="mb-4 text-xs leading-relaxed text-slate-500 sm:text-[13.5px]">Drag &amp; drop kategori dan Topik Ide Pokok untuk mengatur urutan Digest. Sumber berita ditampilkan langsung di bawah setiap topik dan dapat dipindahkan antar topik.</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 sm:text-[13px]">
              <span className={busy?"inline-block h-2 w-2 animate-pulse rounded-full bg-[#0f56a3]":"inline-block h-2 w-2 rounded-full bg-emerald-500"}/>
              <span>{busy?'AI / penyimpanan sedang diproses':'Tidak ada proses crawling berjalan'}</span>
              <span className="text-slate-300">·</span><span>{articles.length} bahan tersedia</span>
            </div>
            <Button type="button" variant="outline" onClick={()=>void runAi()} disabled={busy||!articles.length} className="self-start border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:self-auto sm:text-[13px]">
              <RefreshCw className={'mr-2 h-3.5 w-3.5 '+(busy?'animate-spin':'')}/>{suggestions?'Analisis Ulang AI':'Refetch TOC'}
            </Button>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-3"><strong className="block text-2xl tabular-nums">{nonEmptyCategories.length}</strong><span className="text-xs text-slate-500">Kategori</span></div>
          <div className="rounded-lg bg-slate-50 p-3"><strong className="block text-2xl tabular-nums">{topicCount}</strong><span className="text-xs text-slate-500">Topik Ide Pokok</span></div>
          <div className="rounded-lg bg-slate-50 p-3"><strong className="block text-2xl tabular-nums">{sourceCount}</strong><span className="text-xs text-slate-500">Sumber tertaut</span></div>
          <div className="rounded-lg bg-slate-50 p-3"><strong className="block text-2xl tabular-nums">{tier1Count}/{allTopics.length}</strong><span className="text-xs text-slate-500">Topik memenuhi Tier 1</span></div>
        </div>

        {suggestions&&<div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold text-slate-900">Saran AI terakhir</p><p className="text-xs text-slate-600">{suggestions.articleCount} bahan dianalisis · {suggestions.assignedArticleCount} terkelompok · {suggestions.unassignedArticleIds.length} belum terkelompok</p></div><Button size="sm" onClick={()=>void applySuggestions()} disabled={busy} className="bg-[#0f56a3] hover:bg-[#0c4687]"><CheckCircle2 className="mr-2 h-4 w-4"/>Terapkan saran AI</Button></div>
          <div className="mt-3 max-h-72 space-y-2 overflow-auto">{suggestions.categories.map(category=><div key={category.categoryKey} className="rounded-md border border-blue-100 bg-white p-3"><p className="text-sm font-semibold">{category.categoryName}</p>{category.topics.map(topic=><div key={topic.topicKey} className="mt-2 border-t pt-2"><p className="text-xs font-semibold">{topic.title} · {topic.articleIds.length} sumber</p>{topic.articleIds.map(id=>articles.find(article=>article.id===id)).filter(Boolean).map(article=><p key={article!.id} className="mt-1 text-xs text-slate-500">• {article!.publisher||article!.domain||'Media'} — {article!.title}</p>)}</div>)}</div>)}</div>
          {suggestions.unassignedArticleIds.length>0&&<div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-semibold">Bahan belum terkelompok ({suggestions.unassignedArticleIds.length})</p><p className="mt-1 text-xs text-slate-600">Bahan tidak dihapus. Kamu dapat menambahkannya secara manual ke topik.</p></div>}
        </div>}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-bold text-slate-900">TOC Builder &amp; Reorder</h3><p className="mt-1 text-xs text-slate-500">Kategori → Topik Ide Pokok → Sumber Berita</p></div>
          <div className="flex flex-wrap gap-2">
            <select className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs" value={newCategory} onChange={event=>setNewCategory(event.target.value)}><option value="">Tambah kategori…</option>{MASTER_CATEGORIES.filter(name=>!categories.some(category=>slug(category.name)===slug(name))).map(name=><option key={name} value={name}>{name}</option>)}</select>
            <Button size="sm" variant="outline" onClick={()=>void addCategory()} disabled={busy||!newCategory}><Plus className="mr-1 h-4 w-4"/>Tambah</Button>
          </div>
        </div>

        {categories.length===0?<div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">Belum ada kategori. Jalankan AI atau tambahkan kategori dari master.</div>:<div className="flex flex-col gap-4 sm:gap-5">
          {categories.map((category,categoryIndex)=><article key={category.id} draggable onDragStart={()=>setDragCategoryId(category.id)} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(dragCategoryId)void reorderCategories(dragCategoryId,category.id);setDragCategoryId('')}} className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400"/>
                <span className="text-xs text-slate-400">{String(categoryIndex+1).padStart(2,'0')}</span>
                <Input aria-label="Nama kategori" className="h-9 min-w-0 max-w-md border-transparent bg-transparent px-2 text-sm font-bold text-slate-900 shadow-none focus-visible:border-[#0f56a3]" defaultValue={category.name} key={category.id+category.name} onBlur={event=>{const value=event.target.value.trim();if(value!==category.name){event.target.value=category.name;if(value)void renameCategory(category,value);}}}/>
                <button type="button" title="Hapus kategori" onClick={()=>void deleteCategory(category)} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4"/></button>
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-500">{category.topics.length} topik · {category.topics.reduce((sum,topic)=>sum+topic.sources.length,0)} sumber</span>
            </div>
            {category.topics.map((topic,topicIndex)=><div key={topic.id} draggable onDragStart={event=>{event.stopPropagation();setDragTopicId(topic.id)}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();event.stopPropagation();if(dragTopicId)void reorderTopics(category,dragTopicId,topic.id);setDragTopicId('')}} className="mb-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 transition-all hover:border-slate-300 sm:p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400"/>
                <Checkbox checked={selectedTopicIds.includes(topic.id)} onCheckedChange={value=>setSelectedTopicIds(current=>value===true?[...current,topic.id]:current.filter(id=>id!==topic.id))}/>
                <span className="text-xs text-slate-400">{categoryIndex+1}.{topicIndex+1}</span>
                <Input aria-label="Judul Topik Ide Pokok" className="h-9 min-w-0 flex-1 border-transparent bg-transparent px-2 text-[13px] font-semibold text-slate-800 shadow-none focus-visible:border-[#0f56a3]" defaultValue={topic.title} key={topic.id+topic.title} onBlur={event=>{if(event.target.value.trim()&&event.target.value.trim()!==topic.title)void markEdited('digest_topics',topic.id,{title:event.target.value.trim()});}}/>
                <Badge variant="outline" className="border-slate-300 bg-white text-slate-600">{topic.sources.length} sumber</Badge>
                <Badge variant={topic.sources.some(source=>source.credibility_tier==='tier_1')?'default':'destructive'}>{topic.sources.filter(source=>source.credibility_tier==='tier_1').length} Tier 1</Badge>
                <select aria-label="Pindahkan topik ke kategori" className="h-8 max-w-40 rounded-md border border-slate-300 bg-white px-2 text-xs" value={topic.category_id} onChange={event=>void markEdited('digest_topics',topic.id,{category_id:event.target.value})}>{categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <Button size="icon" variant="ghost" title="Hapus topik" onClick={()=>void deleteTopic(topic)}><Trash2 className="h-4 w-4 text-red-500"/></Button>
              </div>
              <div className="mt-3 space-y-2.5">
                {topic.sources.map(source=><div key={source.id} className="group flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3 transition-all hover:border-slate-300 hover:shadow-sm sm:flex-row sm:items-start">
                  <Checkbox checked={selectedSourceIds.includes(source.id)} onCheckedChange={value=>setSelectedSourceIds(current=>value===true?[...current,source.id]:current.filter(id=>id!==source.id))}/>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2"><Badge variant={source.credibility_tier==='tier_1'?'default':'secondary'}>{source.credibility_tier==='tier_1'?'Tier 1':source.credibility_tier}</Badge><span className="text-xs font-semibold text-slate-700">{source.publisher||source.domain||'Media tidak diketahui'}</span><Badge variant={source.body_text?.trim().length>=250?'outline':'destructive'}>{source.body_text?.trim().length>=250?'Konten terbaca':'Konten belum lengkap'}</Badge></div>
                    <p className="text-[13px] font-medium leading-snug text-slate-800">{source.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{source.published_at?new Date(source.published_at).toLocaleDateString('id-ID'):'Tanggal tidak tersedia'} · Asal: {source.source_type}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {source.article_url&&<a className="inline-flex items-center gap-1 text-xs font-medium text-[#0f56a3] underline underline-offset-2" href={source.article_url} target="_blank" rel="noreferrer">Buka artikel <ExternalLink className="h-3 w-3"/></a>}
                      {source.body_text?.trim().length<250&&source.article_url&&<Button size="sm" variant="outline" className="h-7 text-xs" onClick={()=>void extractSource(source)} disabled={busy}><RefreshCw className="mr-1 h-3 w-3"/>Ambil isi artikel</Button>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                    <select aria-label="Pindahkan sumber ke topik lain" className="h-8 max-w-44 rounded-md border border-slate-300 bg-white px-2 text-xs" defaultValue="" onChange={event=>{if(event.target.value)void moveSource(source,event.target.value);}}><option value="">Pindahkan ke…</option>{allTopics.filter(item=>item.id!==topic.id).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>
                    <Button size="icon" variant="ghost" title="Keluarkan sumber dari TOC" onClick={()=>void removeSource(topic,source)}><Trash2 className="h-4 w-4 text-red-500"/></Button>
                  </div>
                </div>)}
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <select className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-xs" value={sourceChoices[topic.id]??''} onChange={event=>setSourceChoices(current=>({...current,[topic.id]:event.target.value}))}><option value="">Tambah sumber dari Article Pool…</option>{unlinkedArticles.map(article=><option key={article.id} value={article.id}>{article.publisher||article.domain||'Media'} — {article.title}</option>)}</select>
                <Button size="sm" variant="outline" onClick={()=>void addSource(topic)} disabled={busy||!sourceChoices[topic.id]}><Plus className="mr-1 h-4 w-4"/>Tambah sumber</Button>
                {selectedSourceIds.some(id=>topic.sources.some(source=>source.id===id))&&<Button size="sm" variant="outline" onClick={()=>void splitSelectedSources(topic)} disabled={busy}><Split className="mr-1 h-4 w-4"/>Pisahkan sumber</Button>}
              </div>
            </div>)}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row"><Input className="h-9" value={newTopics[category.id]??''} onChange={event=>setNewTopics(current=>({...current,[category.id]:event.target.value}))} placeholder="Tambah Topik Ide Pokok manual…"/><Button size="sm" variant="outline" onClick={()=>void addTopic(category)} disabled={busy||!(newTopics[category.id]??'').trim()}><Plus className="mr-1 h-4 w-4"/>Tambah topik</Button></div>
          </article>)}
        </div>}

        {selectedTopicIds.length>=2&&<div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3"><span className="text-sm">{selectedTopicIds.length} topik dipilih</span><Button size="sm" variant="outline" onClick={()=>void mergeSelectedTopics()} disabled={busy}><Merge className="mr-2 h-4 w-4"/>Gabungkan topik terpilih</Button><Button size="sm" variant="ghost" onClick={()=>setSelectedTopicIds([])}>Batalkan pilihan</Button></div>}
      </section>

      <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
        <h3 className="font-semibold text-slate-900">Validasi TOC sebelum Step 4</h3>
        <div className="mt-3 space-y-2 text-sm text-slate-600">
          <p className="flex items-center gap-2">{nonEmptyCategories.length>=3?<CheckCircle2 className="h-4 w-4 text-emerald-600"/>:<Circle className="h-4 w-4 text-slate-400"/>}Minimal 3 kategori terisi (saat ini {nonEmptyCategories.length}).</p>
          <p className="flex items-center gap-2">{allTopics.every(topic=>topic.sources.length>0)?<CheckCircle2 className="h-4 w-4 text-emerald-600"/>:<Circle className="h-4 w-4 text-slate-400"/>}Setiap Topik Ide Pokok memiliki sumber.</p>
          <p className="flex items-center gap-2">{tier1Count===allTopics.length&&allTopics.length>0?<CheckCircle2 className="h-4 w-4 text-emerald-600"/>:<Circle className="h-4 w-4 text-slate-400"/>}Setiap topik minimal memiliki satu sumber Tier 1 ({tier1Count}/{allTopics.length}).</p>
        </div>
        {allTopics.some(topic=>!topic.sources.some(source=>source.body_text?.trim().length>=250))&&<div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0"/>Ada topik yang belum memiliki isi artikel minimal 250 karakter. TOC dapat diperiksa, tetapi Step 4 akan meminta konten artikel yang memadai sebelum AI menulis.</div>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
          <Button type="button" variant="outline" onClick={onPrevious} disabled={busy} className="border-slate-300 text-xs sm:text-sm">Sebelumnya</Button>
          <span className="text-xs font-medium text-slate-500 sm:text-sm">Step 3 / 5</span>
          <Button type="button" onClick={()=>void confirmToc()} disabled={!ready||busy} className="bg-[#0f56a3] px-5 text-xs text-white hover:bg-[#0c4687] sm:px-6 sm:text-sm">Konfirmasi TOC &amp; Berikutnya</Button>
        </div>
      </section>
      {notice&&<div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      {error&&<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    </div>
  </div>;
}
