import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { fetchGoogleNewsBusinessSnapshot } from '@/features/apify-digest/google-news-business.functions';
import { fetchDigestArticle } from '@/features/digest/digest-builder.functions';
import { generateConfirmedDigest } from '@/features/digest/digest-generation.functions';
import { CheckCircle2, Circle, Database, FileText, Plus, RefreshCw, Sparkles } from 'lucide-react';

export const Route = createFileRoute('/digest-builder')({
  head: () => ({ meta: [{ title: 'Digest Builder | SocioScope' }, { name: 'description', content: 'Bangun Daily Executive Digest dari SERP, berita manual, dan sumber kredibel.' }] }),
  component: DigestBuilderPage,
});

const db = supabase as any;
async function resolveSourceDomain(host: string, publisherName = '') {
  const { data, error } = await db.from('digest_source_domains').select('id,domain,credibility_tier,publisher_name').eq('is_active', true);
  if (error) throw error;
  const normalizedHost = host.toLowerCase().replace(/^www\./, '');
  const normalizedPublisher = publisherName.trim().toLowerCase();
  return (data ?? []).find((row: any) => normalizedPublisher && row.publisher_name.toLowerCase() === normalizedPublisher)
    ?? (data ?? []).find((row: any) => normalizedHost === row.domain || normalizedHost.endsWith('.' + row.domain))
    ?? null;
}
const initialCategories = ['Ekonomi Nasional', 'Politik Nasional', 'Internasional'];
type Article = { id: string; title: string; article_url: string | null; publisher: string | null; domain: string | null; credibility_tier: string; source_type: string; published_at: string | null };
type Topic = { id: string; category_id: string; title: string; summary: string; insight: string };
type Category = { id: string; name: string; sort_order: number };

function DigestBuilderPage() {
  const [edition, setEdition] = useState<any>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedArticle, setSelectedArticle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [bulkUrls, setBulkUrls] = useState('');
  const [generationFeedback, setGenerationFeedback] = useState('');
  const [articleTitle, setArticleTitle] = useState('');
  const [articleUrl, setArticleUrl] = useState('');
  const [articlePublisher, setArticlePublisher] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [snapshotCards, setSnapshotCards] = useState<any[]>([]);
  const [snapshotId, setSnapshotId] = useState('');

  const topicsByCategory = useMemo(() => categories.map(category => ({ ...category, topics: topics.filter(topic => topic.category_id === category.id) })), [categories, topics]);
  const topicSourceCounts = useMemo(() => {
    const counts = new Map<string, { total: number; tier1: number }>();
    for (const topic of topics) {
      const links = (topic as any).sources ?? [];
      counts.set(topic.id, { total: links.length, tier1: links.filter((a: Article) => a.credibility_tier === 'tier_1').length });
    }
    return counts;
  }, [topics]);
  const ready = categories.length >= 3 && topicsByCategory.every(category => category.topics.length >= 1) && topics.every(topic => (topicSourceCounts.get(topic.id)?.tier1 ?? 0) >= 1);

  async function loadEdition(id: string) {
    const [{ data: cats, error: catError }, { data: arts, error: artError }] = await Promise.all([
      db.from('digest_categories').select('*').eq('edition_id', id).order('sort_order'),
      db.from('digest_articles').select('*').order('created_at', { ascending: false }).limit(300),
    ]);
    if (catError) throw catError;
    if (artError) throw artError;
    const catRows = cats ?? [];
    const { data: topicRows, error: topicError } = await db.from('digest_topics').select('*').eq('edition_id', id).order('sort_order');
    if (topicError) throw topicError;
    const { data: linkRows, error: linkError } = await db.from('digest_topic_sources').select('topic_id,article_id');
    if (linkError) throw linkError;
    const articleRows = arts ?? [];
    const mappedTopics = (topicRows ?? []).map((topic: any) => ({
      ...topic,
      sources: (linkRows ?? []).filter((link: any) => link.topic_id === topic.id).map((link: any) => articleRows.find((article: any) => article.id === link.article_id)).filter(Boolean),
    }));
    setCategories(catRows);
    setTopics(mappedTopics);
    setArticles(articleRows);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Silakan login untuk menggunakan Digest Builder.');
      const { data, error: queryError } = await db.from('digest_editions').select('*').eq('user_id', auth.user.id).in('status', ['draft','confirmed','generating','ready']).order('updated_at', { ascending: false }).limit(1).maybeSingle();
      if (queryError) throw queryError;
      if (data) {
        if (active) { setEdition(data); await loadEdition(data.id); }
      }
    })().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Gagal memuat Digest Builder.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function markStructureDirty() {
    if (!edition || !['confirmed','ready','generating'].includes(edition.status)) return;
    const { error: updateError } = await db.from('digest_editions').update({ status: 'draft', editorial_confirmed_at: null, updated_at: new Date().toISOString() }).eq('id', edition.id);
    if (updateError) throw updateError;
    setEdition({ ...edition, status: 'draft', editorial_confirmed_at: null });
  }

  async function createEdition() {
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const { data, error: insertError } = await db.from('digest_editions').insert({ user_id: auth.user.id, title: 'Daily Executive Digest', edition_date: new Date().toISOString().slice(0,10), status: 'draft', workflow_mode: 'manual' }).select('*').single();
      if (insertError) throw insertError;
      setEdition(data);
      for (const [index, name] of initialCategories.entries()) {
        const { error: categoryError } = await db.from('digest_categories').insert({ edition_id: data.id, user_id: auth.user.id, name, sort_order: index + 1 });
        if (categoryError) throw categoryError;
      }
      await loadEdition(data.id);
      setNotice('Draft Digest dibuat. Tiga kategori awal sudah disiapkan; kamu bisa menambah atau mengubah kategori.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal membuat edisi.'); }
    finally { setBusy(false); }
  }

  async function addCategory() {
    await markStructureDirty();
    if (!edition || !newCategory.trim()) return;
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const { error: insertError } = await db.from('digest_categories').insert({ edition_id: edition.id, user_id: auth.user?.id, name: newCategory.trim(), sort_order: categories.length + 1 });
      if (insertError) throw insertError;
      setNewCategory(''); await loadEdition(edition.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menambah kategori.'); }
    finally { setBusy(false); }
  }

  async function addTopic(categoryId: string) {
    await markStructureDirty();
    if (!edition || !newTopic.trim()) return;
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const count = topics.filter(topic => topic.category_id === categoryId).length;
      const { error: insertError } = await db.from('digest_topics').insert({ edition_id: edition.id, category_id: categoryId, user_id: auth.user?.id, title: newTopic.trim(), sort_order: count + 1 });
      if (insertError) throw insertError;
      setNewTopic(''); await loadEdition(edition.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menambah topik.'); }
    finally { setBusy(false); }
  }

  async function captureGoogleNews() {
    if (!window.confirm('Ambil SERP Google News Bisnis sekarang? Proses browser Firecrawl dapat menggunakan kredit pada akun yang terhubung. Hasil akan disimpan sebagai snapshot baru.')) return;
    setBusy(true); setError(''); setNotice('Mengambil halaman Google News Bisnis secara live…');
    try {
      const result = await fetchGoogleNewsBusinessSnapshot({ data: { confirmCredits: true } });
      setSnapshotId(result.snapshotId);
      const { data: cards, error: cardError } = await db.from('google_news_business_cards').select('id,card_order,lead_original_title,google_cluster_url').eq('snapshot_id', result.snapshotId).order('card_order');
      if (cardError) throw cardError;
      const ids = (cards ?? []).map((card: any) => card.id);
      const { data: rows, error: articleError } = ids.length ? await db.from('google_news_business_articles').select('*').in('card_id', ids).order('position') : { data: [], error: null };
      if (articleError) throw articleError;
      setSnapshotCards((cards ?? []).map((card: any) => ({ ...card, articles: (rows ?? []).filter((row: any) => row.card_id === card.id) })));
      setNotice(`SERP berhasil diambil: ${result.cardCount} kelompok dan ${result.articleCount} artikel. Kredit Firecrawl: ${result.creditsUsed ?? 'tidak dilaporkan'}. Pilih artikel untuk dimasukkan ke topik.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pengambilan SERP gagal.'); setNotice(''); }
    finally { setBusy(false); }
  }

  async function saveManualArticle(extracted?: { title?: string; url?: string; content?: string; publishedAt?: string | null; imageUrl?: string | null }) {
    const finalTitle = extracted?.title || articleTitle;
    const finalUrl = extracted?.url || articleUrl;
    if (!finalTitle.trim() || !finalUrl.trim()) { setError('Judul dan URL artikel wajib diisi.'); return; }
    await markStructureDirty();
    setBusy(true); setError('');
    try {
      const parsed = new URL(finalUrl);
      if (parsed.protocol !== 'https:') throw new Error('URL artikel harus menggunakan HTTPS.');
      const domain = parsed.hostname.replace(/^www\./,'').toLowerCase();
      const registry = await resolveSourceDomain(domain, articlePublisher);
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const dedupeKey = finalUrl.trim().toLowerCase().replace(/\/$/,'');
      const { data, error: saveError } = await db.from('digest_articles').upsert({
        user_id: auth.user.id, source_type: 'manual', title: finalTitle.trim(), article_url: finalUrl.trim(),
        publisher: articlePublisher.trim() || registry?.publisher_name || domain, domain,
        credibility_tier: registry?.credibility_tier ?? 'unverified', domain_registry_id: registry?.id ?? null,
        dedupe_key: dedupeKey, body_text: extracted?.content ?? '', published_at: extracted?.publishedAt ?? null, image_url: extracted?.imageUrl ?? null, raw_payload: { added_manually: true, auto_fetched: Boolean(extracted) },
      }, { onConflict: 'user_id,dedupe_key' }).select('*').single();
      if (saveError) throw saveError;
      setArticleTitle(''); setArticleUrl(''); setArticlePublisher('');
      await loadEdition(edition.id);
      setSelectedArticle(data.id);
      setNotice(`Artikel disimpan. Klasifikasi domain: ${data.credibility_tier}. ${extracted ? 'Konten berhasil diambil otomatis.' : ''}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menyimpan artikel.'); }
    finally { setBusy(false); }
  }

  async function autoFetchArticle() {
    if (!articleUrl.trim()) { setError('Masukkan URL berita terlebih dahulu.'); return; }
    if (!window.confirm('Ambil isi artikel melalui Firecrawl? Pengambilan ini dapat menggunakan kredit Firecrawl.')) return;
    setBusy(true); setError(''); setNotice('Mengambil metadata dan isi artikel…');
    try {
      const result = await fetchDigestArticle({ data: { url: articleUrl.trim() } });
      await saveManualArticle(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengambil artikel.');
      setNotice('');
    } finally { setBusy(false); }
  }

  async function importBulkUrls() {
    const urls = bulkUrls.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (!urls.length) return;
    if (!window.confirm('Impor ' + urls.length + ' URL? Setiap URL diekstrak dan dapat menggunakan kredit Firecrawl.')) return;
    setBusy(true); setError('');
    let saved = 0;
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      for (const url of urls) {
        const result = await fetchDigestArticle({ data: { url } });
        const parsed = new URL(result.url);
        const domain = parsed.hostname.replace(/^www\./, '').toLowerCase();
        const registry = await resolveSourceDomain(domain);
        const dedupeKey = result.url.toLowerCase().replace(/\/$/, '');
        const { error: saveError } = await db.from('digest_articles').upsert({
          user_id: auth.user.id, source_type: 'manual', title: result.title || domain,
          article_url: result.url, publisher: registry?.publisher_name || domain, domain,
          credibility_tier: registry?.credibility_tier ?? 'unverified', domain_registry_id: registry?.id ?? null,
          dedupe_key: dedupeKey, body_text: result.content, published_at: result.publishedAt,
          image_url: result.imageUrl, raw_payload: { bulk_import: true },
        }, { onConflict: 'user_id,dedupe_key' });
        if (saveError) throw saveError;
        saved++;
      }
      await loadEdition(edition.id);
      setNotice(saved + ' dari ' + urls.length + ' URL berhasil diimpor.');
      setBulkUrls('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Bulk import terhenti.');
      setNotice(saved + ' URL sudah tersimpan sebelum terjadi kesalahan.');
    } finally { setBusy(false); }
  }

  async function uploadSourceFiles(files: FileList | null) {
    if (!files?.length || !edition) return;
    setBusy(true); setError('');
    let count = 0;
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      for (const file of Array.from(files)) {
        if (file.size > 20 * 1024 * 1024) throw new Error(file.name + ' melebihi batas 20 MB.');
        const path = auth.user.id + '/' + crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const { error: uploadError } = await supabase.storage.from('digest-source-files').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        const { error: insertError } = await db.from('digest_articles').insert({
          user_id: auth.user.id, source_type: 'upload', title: file.name, article_url: null,
          publisher: 'Dokumen unggahan', domain: null, credibility_tier: 'unverified',
          dedupe_key: 'upload:' + path, storage_path: path,
          raw_payload: { file_name: file.name, mime_type: file.type, size: file.size },
        });
        if (insertError) throw insertError;
        count++;
      }
      await loadEdition(edition.id);
      setNotice(count + ' dokumen berhasil diunggah. Ekstraksi isi PDF/DOCX masih memerlukan parser dokumen.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload dokumen gagal.');
    } finally { setBusy(false); }
  }

  async function importSocioApiNewsHistory() {
    setBusy(true); setError(''); let count=0;
    try {
      const {data:history,error:historyError}=await db.from('monitoring_searches').select('id,created_at,response_json').eq('platform','news').eq('action','search_post').eq('sync_status','success').order('created_at',{ascending:false}).limit(30);
      if(historyError) throw historyError;
      const {data:auth}=await supabase.auth.getUser(); if(!auth.user) throw new Error('Sesi login tidak ditemukan.');
      for(const row of history??[]) {
        const payload=row.response_json??{};
        const list=Array.isArray(payload.data)?payload.data:[];
        for(const item of list) {
          const url=typeof item.url==='string'?item.url:typeof item.link==='string'?item.link:'';
          if(!url.startsWith('https://')) continue;
          const parsed=new URL(url); const domain=parsed.hostname.replace(/^www\./,'').toLowerCase();
          const rawText=typeof item.text==='string'?item.text:'';
          const title=typeof item.title==='string'?item.title:rawText.split(/\r?\n/).map((v:string)=>v.trim()).find(Boolean)||url;
          const registry=await resolveSourceDomain(domain);
          const {error:saveError}=await db.from('digest_articles').upsert({user_id:auth.user.id,source_type:'socioapi',title,article_url:url,publisher:registry?.publisher_name||domain,domain,body_text:rawText,published_at:item.published_at||item.created_at||row.created_at,credibility_tier:registry?.credibility_tier??'unverified',domain_registry_id:registry?.id??null,dedupe_key:url.toLowerCase().replace(/\/$/,''),raw_payload:{monitoring_search_id:row.id,platform:'news'}},{onConflict:'user_id,dedupe_key'});
          if(saveError) throw saveError; count++;
        }
      }
      await loadEdition(edition.id); setNotice(String(count)+' artikel dari riwayat SocioAPI News dimasukkan ke Article Pool. Tidak ada request/kredit API baru.');
    } catch(cause) { setError(cause instanceof Error?cause.message:'Gagal mengimpor riwayat SocioAPI.'); }
    finally { setBusy(false); }
  }

  async function importApifyArticleStore() {
    setBusy(true); setError(''); let count=0;
    try {
      const {data:rows,error:rowsError}=await db.from('apify_digest_articles').select('id,title,source,source_url,publisher_url,google_news_url,published_at,raw,environment').eq('environment','qa').order('created_at',{ascending:false}).limit(100);
      if(rowsError) throw rowsError;
      const {data:auth}=await supabase.auth.getUser(); if(!auth.user) throw new Error('Sesi login tidak ditemukan.');
      for(const row of rows??[]) {
        const raw=row.raw??{}; const url=raw.link||row.publisher_url||row.google_news_url;
        if(typeof url!=='string'||!url.startsWith('https://')) continue;
        const domainUrl=typeof row.source_url==='string'?row.source_url:url;
        const domain=new URL(domainUrl).hostname.replace(/^www\./,'').toLowerCase();
        const registry=await resolveSourceDomain(domain,row.source||'');
        const {error:saveError}=await db.from('digest_articles').upsert({user_id:auth.user.id,source_type:'apify',title:row.title||raw.title||url,article_url:url,publisher:row.source||registry?.publisher_name||domain,domain,published_at:row.published_at||raw.publishedAt||null,credibility_tier:registry?.credibility_tier??'unverified',domain_registry_id:registry?.id??null,dedupe_key:url.toLowerCase().replace(/\/$/,''),raw_payload:{apify_article_id:row.id,environment:row.environment,raw}},{onConflict:'user_id,dedupe_key'});
        if(saveError) throw saveError; count++;
      }
      await loadEdition(edition.id); setNotice(String(count)+' artikel dari Apify Article Store (QA) dimasukkan. Data QA tetap diberi label QA; ambil isi artikel sebelum AI.');
    } catch(cause) { setError(cause instanceof Error?cause.message:'Gagal mengimpor Apify Article Store.'); }
    finally { setBusy(false); }
  }

  async function enrichSelectedArticle() {
    const article=articles.find(item=>item.id===selectedArticle);
    if(!article?.article_url) { setError('Pilih artikel yang memiliki URL.'); return; }
    if(!window.confirm('Ambil isi artikel melalui Firecrawl? Pengambilan ini dapat menggunakan kredit Firecrawl.')) return;
    await markStructureDirty();
    setBusy(true); setError('');
    try {
      const extracted=await fetchDigestArticle({data:{url:article.article_url}});
      const parsed=new URL(extracted.url||article.article_url);
      const domain=article.domain||parsed.hostname.replace(/^www\./,'').toLowerCase();
      const {error:updateError}=await db.from('digest_articles').update({title:extracted.title||article.title,article_url:extracted.url||article.article_url,body_text:extracted.content,published_at:extracted.publishedAt||article.published_at,image_url:extracted.imageUrl||null,updated_at:new Date().toISOString()}).eq('id',article.id);
      if(updateError) throw updateError;
      await loadEdition(edition.id); setNotice('Isi artikel berhasil diambil dari '+domain+'. Kredit Firecrawl: '+(extracted.creditsUsed??'tidak dilaporkan')+'.');
    } catch(cause) { setError(cause instanceof Error?cause.message:'Gagal mengambil isi artikel.'); }
    finally { setBusy(false); }
  }

  async function importGoogleArticle(article: any) {
    if (!window.confirm('Ambil isi artikel penuh melalui Firecrawl? Pengambilan ini dapat menggunakan kredit Firecrawl.')) return;
    await markStructureDirty();
    setBusy(true); setError('');
    try {
      const canonical = article.original_url || article.article_url;
      const extracted = await fetchDigestArticle({ data: { url: canonical } });
      const parsed = new URL(extracted.url || canonical);
      const publisher = article.publisher || article.original_publisher || '';
      const registry=await resolveSourceDomain(parsed.hostname, publisher);
      const domain = registry?.domain || parsed.hostname.replace(/^www\./,'').toLowerCase();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const resolvedUrl = extracted.url || canonical;
      const { data, error: saveError } = await db.from('digest_articles').upsert({
        user_id: auth.user.id, source_type: 'google_news', title: extracted.title || article.title || article.original_title,
        article_url: resolvedUrl, publisher: registry?.publisher_name || publisher, domain,
        published_at: extracted.publishedAt || article.published_at || article.original_published_at,
        image_url: extracted.imageUrl || article.image_url, body_text: extracted.content,
        credibility_tier: registry?.credibility_tier ?? 'unverified', domain_registry_id: registry?.id ?? null,
        dedupe_key: resolvedUrl.toLowerCase().replace(/\/$/,''),
        raw_payload: { google_news_snapshot_id: snapshotId, source_article_id: article.id, original_google_news_url: canonical },
      }, { onConflict: 'user_id,dedupe_key' }).select('*').single();
      if (saveError) throw saveError;
      setArticles(old => [data, ...old.filter(item => item.id !== data.id)]);
      setSelectedArticle(data.id);
      setNotice(`Artikel dan isi berita berhasil dimasukkan ke Article Pool. Domain: ${domain} · Kredibilitas: ${data.credibility_tier} · Kredit Firecrawl: ${extracted.creditsUsed ?? 'tidak dilaporkan'}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal mengimpor artikel.'); }
    finally { setBusy(false); }
  }

  async function linkArticle() {
    await markStructureDirty();
    if (!selectedTopic || !selectedArticle) { setError('Pilih Topik Ide Pokok dan artikel terlebih dahulu.'); return; }
    setBusy(true); setError('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      const { error: linkError } = await db.from('digest_topic_sources').upsert({ topic_id: selectedTopic, article_id: selectedArticle, user_id: auth.user.id, source_role: 'supporting' }, { onConflict: 'topic_id,article_id' });
      if (linkError) throw linkError;
      await loadEdition(edition.id);
      setNotice('Sumber berhasil ditautkan ke Topik Ide Pokok.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal menautkan sumber.'); }
    finally { setBusy(false); }
  }

  async function confirmStructure() {
    if (!ready) { setError('Struktur belum memenuhi syarat: minimal 3 kategori, minimal 1 topik per kategori, dan minimal 1 sumber Tier 1 pada setiap topik.'); return; }
    const { error: updateError } = await db.from('digest_editions').update({ status: 'confirmed', editorial_confirmed_at: new Date().toISOString() }).eq('id', edition.id);
    if (updateError) { setError(updateError.message); return; }
    setEdition({ ...edition, status: 'confirmed', editorial_confirmed_at: new Date().toISOString() });
    setStep(3);
    setNotice('Pengelompokan dikonfirmasi. AI hanya boleh dijalankan setelah tahap ini.');
  }

  async function runAiGeneration() {
    if (!edition || (edition.status !== 'confirmed' && edition.status !== 'ready')) {
      setError('Konfirmasi struktur wajib dilakukan sebelum AI.');
      return;
    }
    setBusy(true); setError('');
    setNotice('Gemini sedang menyusun Ringkasan dan Insight berdasarkan sumber terpilih…');
    try {
      const result = await generateConfirmedDigest({ data: { editionId: edition.id, feedback: generationFeedback || undefined } });
      setEdition({ ...edition, status: 'ready' });
      await loadEdition(edition.id);
      setStep(5);
      setNotice('Digest berhasil dibuat oleh ' + result.model + ' untuk ' + result.topicCount + ' topik. Hasil tersimpan di database.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Generasi AI gagal.');
      setNotice('');
    } finally { setBusy(false); }
  }

  async function moveCategory(categoryId: string, direction: -1|1) {
    await markStructureDirty();
    const index=categories.findIndex(item=>item.id===categoryId); const next=index+direction;
    if(index<0||next<0||next>=categories.length) return;
    setBusy(true);
    try { const first=categories[index], second=categories[next]; const {error:a}=await db.from('digest_categories').update({sort_order:second.sort_order}).eq('id',first.id); if(a) throw a; const {error:b}=await db.from('digest_categories').update({sort_order:first.sort_order}).eq('id',second.id); if(b) throw b; await loadEdition(edition.id); }
    catch(cause){setError(cause instanceof Error?cause.message:'Gagal mengubah urutan kategori.');}
    finally{setBusy(false);}
  }

  async function moveTopic(topicId: string, direction: -1|1) {
    await markStructureDirty();
    const topic=topics.find(item=>item.id===topicId); if(!topic) return;
    const siblings=topics.filter(item=>item.category_id===topic.category_id).sort((a,b)=>((a as any).sort_order??0)-((b as any).sort_order??0));
    const index=siblings.findIndex(item=>item.id===topicId), next=index+direction;
    if(next<0||next>=siblings.length) return;
    setBusy(true);
    try { const first=siblings[index] as any, second=siblings[next] as any; const {error:a}=await db.from('digest_topics').update({sort_order:second.sort_order}).eq('id',first.id); if(a) throw a; const {error:b}=await db.from('digest_topics').update({sort_order:first.sort_order}).eq('id',second.id); if(b) throw b; await loadEdition(edition.id); }
    catch(cause){setError(cause instanceof Error?cause.message:'Gagal mengubah urutan topik.');}
    finally{setBusy(false);}
  }

  async function copyDigest() {
    const lines=[edition?.title||'Daily Executive Digest',edition?.edition_date||'', ''];
    for(const category of topicsByCategory) {
      lines.push(category.name);
      for(const topic of category.topics) {
        lines.push(topic.title,'Ringkasan',topic.summary||'Belum tersedia','Insight',topic.insight||'Belum tersedia','Sumber');
        for(const source of (topic as any).sources??[]) lines.push('- '+(source.publisher||source.domain||'Media')+': '+source.title+' '+(source.article_url||''));
        lines.push('');
      }
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    setNotice('Isi Digest disalin ke clipboard.');
  }

  async function saveCopy(topic: Topic, field: 'summary'|'insight', value: string) {
    const { error: updateError } = await db.from('digest_topics').update({ [field]: value, updated_at: new Date().toISOString() }).eq('id', topic.id);
    if (updateError) setError(updateError.message);
  }

  return <main className="min-h-screen bg-background text-foreground"><div className="min-h-screen lg:flex"><AppSidebar/><div className="app-main min-w-0 flex-1"><div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Daily Executive Digest</p><h1 className="mt-1 text-3xl font-bold">Digest Builder</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Ambil SERP secara live, kurasi sumber, susun kategori dan Topik Ide Pokok, lalu konfirmasi struktur sebelum generasi AI.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void createEdition()} disabled={busy}>Buat edisi baru</Button><a href="/digest-data" className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Arsip Digest</a></div></header>
    <div className="grid gap-2 md:grid-cols-5">{['Input Berita','Kategori & Topik','Generate Digest','TOC Builder','Edit & Export'].map((label,index)=><button key={label} onClick={()=>setStep(index+1)} className={`rounded-lg border p-3 text-left ${step===index+1?'border-primary bg-primary/5':''}`}><span className="text-xs text-muted-foreground">STEP {index+1}</span><strong className="mt-1 block text-sm">{label}</strong></button>)}</div>
    {loading ? <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Memeriksa database Digest…</div> : !edition ? <section className="rounded-xl border bg-card p-6"><h2 className="text-xl font-semibold">Mulai edisi baru</h2><p className="mt-2 text-sm text-muted-foreground">Satu edisi minimal memiliki tiga kategori. Sistem menyiapkan Ekonomi Nasional, Politik Nasional, dan Internasional sebagai titik awal.</p><Button className="mt-4" onClick={()=>void createEdition()} disabled={busy}>Buat Draft Daily Digest</Button></section> : <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"><div><p className="text-xs text-muted-foreground">EDISI AKTIF · {edition.edition_date}</p><h2 className="font-semibold">{edition.title}</h2></div><span className="rounded-full border px-3 py-1 text-xs">{edition.status}</span></div>
      {step===1&&<div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-5"><div className="flex items-center gap-2"><Database size={18}/><h2 className="font-semibold">Sumber berita terintegrasi</h2></div><p className="mt-2 text-sm text-muted-foreground">Gabungkan hasil SERP Google News, artikel Apify, dan arsip hasil pencarian SocioAPI News. Data yang sudah tersimpan dapat diimpor tanpa menjalankan pencarian baru.</p><div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void importApifyArticleStore()} disabled={busy}>Impor Apify Article Store (QA)</Button><Button variant="outline" onClick={()=>void importSocioApiNewsHistory()} disabled={busy}>Impor riwayat SocioAPI News</Button></div><div className="mt-4 flex items-center gap-2"><Database size={18}/><h2 className="font-semibold">Ambil SERP Google News secara live</h2></div><p className="mt-2 text-sm text-muted-foreground">Saat tombol ditekan, server meminta halaman Google News Bisnis terbaru melalui browser Firecrawl, mempertahankan batas cluster, lead article, dan dua artikel terkait pertama.</p><p className="mt-3 break-all rounded-md bg-muted p-3 text-xs">news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtbGtHZ0pKUkNnQVAB</p><Button className="mt-3" onClick={()=>void captureGoogleNews()} disabled={busy}><RefreshCw size={15} className="mr-2"/>{busy?'Mengambil…':'Ambil SERP Bisnis sekarang'}</Button><p className="mt-2 text-xs text-muted-foreground">Membutuhkan FIRECRAWL_API_KEY di Vercel Preview. Pengambilan menggunakan kredit Firecrawl.</p></section>
        <section className="rounded-xl border bg-card p-5"><div className="flex items-center gap-2"><FileText size={18}/><h2 className="font-semibold">Tambah berita manual melalui URL</h2></div><label className="mt-3 block text-sm">Judul artikel</label><input className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={articleTitle} onChange={e=>setArticleTitle(e.target.value)} placeholder="Judul berita…"/><label className="mt-3 block text-sm">URL artikel</label><input className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={articleUrl} onChange={e=>setArticleUrl(e.target.value)} placeholder="https://…"/><label className="mt-3 block text-sm">Nama media (opsional)</label><input className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={articlePublisher} onChange={e=>setArticlePublisher(e.target.value)} placeholder="Nama penerbit"/><div className="mt-3 flex flex-wrap gap-2"><Button onClick={()=>void autoFetchArticle()} disabled={busy}>Ambil otomatis & simpan</Button><Button variant="outline" onClick={()=>void saveManualArticle()} disabled={busy}>Simpan URL saja</Button></div><p className="mt-2 text-xs text-muted-foreground">Auto-fetch memakai Firecrawl server-side; kunci API tidak dikirim ke browser. Domain dicocokkan dengan Registry Kredibilitas.</p><label className="mt-4 block text-sm font-medium">Bulk import URL (satu URL per baris)</label><textarea value={bulkUrls} onChange={e=>setBulkUrls(e.target.value)} rows={4} className="mt-1 w-full rounded-md border bg-background p-3 text-sm" placeholder="https://media.id/berita-1\nhttps://media.id/berita-2"/><Button className="mt-2" variant="outline" onClick={()=>void importBulkUrls()} disabled={busy||!bulkUrls.trim()}>Impor semua URL</Button><label className="mt-4 block text-sm font-medium">Upload PDF, DOCX, TXT (maks. 20 MB/file)</label><input className="mt-2 block w-full text-sm" type="file" multiple accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={e=>void uploadSourceFiles(e.target.files)}/><p className="mt-1 text-xs text-muted-foreground">File disimpan privat di Supabase Storage. File upload tercatat sebagai sumber; ekstraksi isi PDF/DOCX belum diaktifkan.</p></section>
        {snapshotCards.length>0&&<section className="rounded-xl border bg-card p-5 xl:col-span-2"><h2 className="font-semibold">Kelompok SERP yang berhasil diambil · {snapshotCards.length} kelompok</h2><div className="mt-3 grid gap-3 lg:grid-cols-2">{snapshotCards.map(card=><article key={card.id} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Kelompok {card.card_order} · lead + related</p><h3 className="mt-1 font-semibold">{card.articles?.[0]?.title||card.lead_original_title}</h3><div className="mt-2 space-y-2">{(card.articles??[]).map((article:any)=><div key={article.id} className="rounded-md bg-muted/40 p-2"><p className="text-sm">{article.title}</p><p className="text-xs text-muted-foreground">{article.publisher||'Publisher tidak tersedia'}</p><Button size="sm" variant="outline" className="mt-2" onClick={()=>void importGoogleArticle(article)} disabled={busy}>Masukkan ke Article Pool</Button></div>)}</div><p className="mt-2 text-xs text-muted-foreground">Snapshot memuat artikel utama dan dua artikel terkait pertama. Untuk perspektif lain dalam cluster yang sama, <a className="text-primary underline" href={card.google_cluster_url||'#'} target="_blank" rel="noreferrer">buka seluruh perspektif di Google News</a>.</p></article>)}</div></section>}
      </div>}
      {step===2&&<div className="space-y-4"><section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Kategori Digest</h2><p className="mt-1 text-sm text-muted-foreground">Minimal tiga kategori dalam satu edisi.</p><div className="mt-3 flex gap-2"><input value={newCategory} onChange={e=>setNewCategory(e.target.value)} placeholder="Nama kategori baru…" className="h-10 flex-1 rounded-md border bg-background px-3 text-sm"/><Button onClick={()=>void addCategory()} disabled={busy||!newCategory.trim()}><Plus size={15} className="mr-1"/>Tambah</Button></div><div className="mt-3 grid gap-2 sm:grid-cols-3">{categories.map(cat=><div key={cat.id} className="rounded-lg border p-3"><strong>{cat.name}</strong><p className="text-xs text-muted-foreground">{topics.filter(t=>t.category_id===cat.id).length} Topik Ide Pokok</p></div>)}</div></section>
        <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Topik Ide Pokok & sumber berita</h2><p className="mt-1 text-sm text-muted-foreground">Setiap kategori minimal satu topik; setiap topik wajib memiliki sedikitnya satu domain Tier 1.</p><div className="mt-3 grid gap-2 md:grid-cols-[1fr_2fr]"><select className="h-10 rounded-md border bg-background px-3 text-sm" value={selectedCategory} onChange={e=>setSelectedCategory(e.target.value)}><option value="">Pilih kategori untuk topik</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select className="h-10 rounded-md border bg-background px-3 text-sm" value={selectedTopic} onChange={e=>setSelectedTopic(e.target.value)}><option value="">Pilih topik</option>{topicsByCategory.flatMap(c=>c.topics.map(t=><option key={t.id} value={t.id}>{c.name} — {t.title}</option>))}</select><div className="flex gap-2"><input value={newTopic} onChange={e=>setNewTopic(e.target.value)} placeholder="Nama Topik Ide Pokok…" className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"/><Button onClick={()=>void addTopic(selectedCategory)} disabled={busy||!newTopic.trim()||!selectedCategory}>Tambah topik</Button></div></div>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">{topicsByCategory.map(cat=><article key={cat.id} className="rounded-lg border p-3"><h3 className="font-semibold">{cat.name}</h3>{cat.topics.map(topic=><div key={topic.id} className="mt-2 rounded-md bg-muted/40 p-3"><p className="font-medium">{topic.title}</p><p className="text-xs text-muted-foreground">{(topic as any).sources?.length??0} sumber · {(topic as any).sources?.filter((a:Article)=>a.credibility_tier==='tier_1').length??0} Tier 1</p></div>)}</article>)}</div>
          <div className="mt-4 rounded-lg border p-3"><h3 className="font-medium">Article Pool · {articles.length} artikel</h3><div className="mt-2 max-h-72 space-y-2 overflow-auto">{articles.map(article=><label key={article.id} className="flex cursor-pointer items-start gap-2 rounded-md border p-2"><input type="radio" name="digest-article" checked={selectedArticle===article.id} onChange={()=>setSelectedArticle(article.id)}/><span className="min-w-0 flex-1"><strong className="block text-sm">{article.title}</strong><span className="text-xs text-muted-foreground">{article.publisher||article.domain} · {article.domain} · {article.credibility_tier}</span></span></label>)}</div><div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void enrichSelectedArticle()} disabled={busy||!selectedArticle}>Ambil isi artikel terpilih</Button><Button onClick={()=>void linkArticle()} disabled={busy||!selectedTopic||!selectedArticle}>Tautkan sumber ke topik terpilih</Button></div></div>
        </section>
        <section className="rounded-xl border p-5"><h2 className="font-semibold">Validasi sebelum AI</h2><div className="mt-3 space-y-2">{[{ok:categories.length>=3,label:`Minimal 3 kategori (saat ini ${categories.length})`},{ok:topicsByCategory.every(c=>c.topics.length>=1),label:'Setiap kategori minimal 1 Topik Ide Pokok'},{ok:topics.every(t=>(topicSourceCounts.get(t.id)?.tier1??0)>=1),label:'Setiap topik minimal 1 sumber domain Tier 1'}].map(item=><p key={item.label} className="flex items-center gap-2 text-sm">{item.ok?<CheckCircle2 className="h-4 w-4 text-emerald-600"/>:<Circle className="h-4 w-4 text-muted-foreground"/>}{item.label}</p>)}</div><Button className="mt-4" onClick={()=>void confirmStructure()} disabled={!ready||busy}>Konfirmasi Pengelompokan Topik</Button></section>
      </div>}
      {step===3&&<section className="rounded-xl border bg-card p-5"><div className="flex items-center gap-2"><Sparkles size={18}/><h2 className="font-semibold">Generate Digest dengan Gemini</h2></div><p className="mt-2 text-sm text-muted-foreground">AI hanya menerima kategori, topik, dan artikel yang sudah dipilih serta dikonfirmasi. Untuk setiap topik, AI membuat Ringkasan faktual dan Insight analitis secara terpisah.</p><label className="mt-4 block text-sm font-medium">Feedback / arahan tambahan (opsional)</label><textarea value={generationFeedback} onChange={e=>setGenerationFeedback(e.target.value)} rows={3} className="mt-1 w-full rounded-md border bg-background p-3 text-sm" placeholder="Contoh: fokuskan pada dampak kebijakan terhadap industri dan risiko jangka pendek…"/><div className="mt-4 rounded-lg border bg-muted/30 p-3 text-sm"><p className="font-medium">Pemeriksaan sebelum generasi</p><p className="mt-1 text-muted-foreground">{categories.length} kategori · {topics.length} topik · sumber terhubung {topics.reduce((n,t)=>n+((t as any).sources?.length??0),0)} artikel</p><p className="mt-1 text-xs text-muted-foreground">Model: GEMINI_MODEL (default gemini-2.5-flash). API key hanya dibaca server-side.</p></div><Button className="mt-4" onClick={()=>void runAiGeneration()} disabled={busy||!ready||(edition.status!=='confirmed'&&edition.status!=='ready')}><Sparkles size={15} className="mr-2"/>{busy?'AI sedang bekerja…':edition.status==='ready'?'Generate ulang dengan feedback':'Generate Digest sekarang'}</Button><p className="mt-3 text-xs text-muted-foreground">Setiap generasi dicatat pada digest_generation_runs. Sistem memeriksa bahwa AI hanya mengembalikan sumber yang sudah ditautkan ke masing-masing topik.</p></section>}
      {step===4&&<section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">TOC Builder</h2><p className="mt-2 text-sm text-muted-foreground">Atur urutan kategori dan Topik Ide Pokok. Perubahan urutan langsung disimpan ke database.</p>{topicsByCategory.map((cat,index)=><article key={cat.id} className="mt-3 rounded-lg border p-3"><div className="flex items-center justify-between gap-2"><div><span className="text-xs text-muted-foreground">BAGIAN {index+1}</span><h3 className="font-semibold">{cat.name}</h3></div><div className="flex gap-1"><Button size="sm" variant="outline" disabled={busy||index===0} onClick={()=>void moveCategory(cat.id,-1)}>↑</Button><Button size="sm" variant="outline" disabled={busy||index===categories.length-1} onClick={()=>void moveCategory(cat.id,1)}>↓</Button></div></div>{cat.topics.map((topic,topicIndex)=><div key={topic.id} className="mt-2 flex items-center justify-between gap-2 rounded-md bg-muted/40 p-2"><div><p className="text-sm font-medium">{index+1}.{topicIndex+1} {topic.title}</p><p className="text-xs text-muted-foreground">{(topic as any).sources?.length??0} sumber</p></div><div className="flex gap-1"><Button size="sm" variant="outline" disabled={busy||topicIndex===0} onClick={()=>void moveTopic(topic.id,-1)}>↑</Button><Button size="sm" variant="outline" disabled={busy||topicIndex===cat.topics.length-1} onClick={()=>void moveTopic(topic.id,1)}>↓</Button></div></div>)}</article>)}</section>}
      {step===5&&<section className="rounded-xl border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Edit & Export Digest</h2><p className="mt-1 text-sm text-muted-foreground">Edit Ringkasan dan Insight; perubahan disimpan saat kolom kehilangan fokus.</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>void copyDigest()}>Copy to clipboard</Button><Button size="sm" variant="outline" onClick={()=>window.print()}>Print / Save PDF</Button></div></div>{topicsByCategory.map(cat=><article key={cat.id} className="mt-4 rounded-lg border p-3"><h3 className="font-semibold">{cat.name}</h3>{cat.topics.map(topic=><div key={topic.id} className="mt-3 space-y-2"><h4 className="font-medium">{topic.title}</h4><label className="block text-sm">Ringkasan</label><textarea defaultValue={topic.summary} onBlur={e=>void saveCopy(topic,'summary',e.target.value)} rows={5} className="w-full rounded-md border bg-background p-3 text-sm"/><label className="block text-sm">Insight</label><textarea defaultValue={topic.insight} onBlur={e=>void saveCopy(topic,'insight',e.target.value)} rows={5} className="w-full rounded-md border bg-background p-3 text-sm"/><div className="rounded-md bg-muted/30 p-3"><p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Sumber Berita</p>{((topic as any).sources??[]).map((source:Article)=><div key={source.id} className="mb-1 text-xs"><a className="text-primary underline" href={source.article_url||'#'} target="_blank" rel="noreferrer">{source.publisher||source.domain||'Media'} — {source.title}</a><span className="ml-2 text-muted-foreground">{source.credibility_tier}</span></div>)}</div></div>)}</article>)}</section>}
    </>}
    {notice&&<div role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{notice}</div>}{error&&<div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
    <footer className="border-t pt-4 text-xs text-muted-foreground">Database Supabase · RLS per pengguna · SERP live melalui Firecrawl Browser · Article Pool mendukung sumber manual dan Google News · AI Gemini aktif setelah konfirmasi topik; upload dokumen masih memerlukan ekstraksi teks.</footer>
  </div></div></div></main>;
}
