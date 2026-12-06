import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchGoogleNewsBusinessSnapshot } from './google-news-business.functions';
import { Button } from '@/components/ui/button';
import { AlertCircle, CheckCircle2, Plus, RefreshCw, RotateCcw, Save, Trash2, Upload } from 'lucide-react';

type ArticleDraft = {
  id?: string;
  position: number;
  article_type: 'google_lead' | 'google_related' | 'manual';
  original_title: string;
  original_url: string;
  original_publisher: string;
  original_published_at: string;
  original_image_url: string;
  image_url: string;
  title: string;
  article_url: string;
  publisher: string;
  published_at: string;
};
type CardDraft = { id: string; card_order: number; lead_original_title: string | null; articles: ArticleDraft[] };
type SnapshotRow = { id: string; fetched_at: string; total_cards: number; source_url: string; status: string };
type ExtractedArticle = { title?: string; url?: string; publisher?: string | null; publishedAt?: string | null; imageUrl?: string | null };
type ExtractedCard = { order?: number; lead?: ExtractedArticle | null; articles?: ExtractedArticle[]; moreCoverageUrl?: string | null };

const db = supabase as any;
const SOURCE_URL = 'https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtbGtHZ0pKUkNnQVAB?hl=id&gl=ID&ceid=ID%3Aid';
const toLocalInput = (value: string | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const normalizePublishedAt = (value: string | null | undefined, referenceTime = new Date()): string | null => {
  if (!value?.trim()) return null;
  const raw = value.trim();
  const absolute = new Date(raw);
  if (!Number.isNaN(absolute.getTime())) return absolute.toISOString();
  const normalized = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(kemarin|yesterday)$/.test(normalized)) {
    const date = new Date(referenceTime);
    date.setDate(date.getDate() - 1);
    return date.toISOString();
  }
  if (/^(baru saja|baru-baru ini|just now|moments ago)$/.test(normalized)) return referenceTime.toISOString();
  const match = normalized.match(/(\d+)\s*(detik|second|seconds|sec|menit|minute|minutes|min|jam|hour|hours|hr|hari|day|days|minggu|week|weeks|bulan|month|months|tahun|year|years)\s*(yang\s*)?(lalu|ago)?/);
  if (!match) return null;
  const amount = Number(match[1]);
  const multipliers: Record<string, number> = {
    detik: 1_000, second: 1_000, seconds: 1_000, sec: 1_000,
    menit: 60_000, minute: 60_000, minutes: 60_000, min: 60_000,
    jam: 3_600_000, hour: 3_600_000, hours: 3_600_000, hr: 3_600_000,
    hari: 86_400_000, day: 86_400_000, days: 86_400_000,
    minggu: 604_800_000, week: 604_800_000, weeks: 604_800_000,
    bulan: 2_592_000_000, month: 2_592_000_000, months: 2_592_000_000,
    tahun: 31_536_000_000, year: 31_536_000_000, years: 31_536_000_000,
  };
  const unit = match[2];
  const multiplier = unit ? multipliers[unit] : undefined;
  return Number.isFinite(amount) && multiplier ? new Date(referenceTime.getTime() - amount * multiplier).toISOString() : null;
};
const toIso = (value: string) => { if (!value) return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date.toISOString(); };
const emptyManual = (position: number): ArticleDraft => ({
  position, article_type: 'manual', original_title: '', original_url: '', original_publisher: '', original_published_at: '',
  original_image_url: '', image_url: '', title: '', article_url: '', publisher: '', published_at: '',
});

function toArticleDraft(row: any): ArticleDraft {
  return {
    id: row.id, position: row.position, article_type: row.article_type,
    original_title: row.original_title ?? '', original_url: row.original_url ?? '',
    original_publisher: row.original_publisher ?? '', original_published_at: row.original_published_at ?? '',
    original_image_url: row.original_image_url ?? '', image_url: row.image_url ?? '',
    title: row.title ?? '', article_url: row.article_url ?? '', publisher: row.publisher ?? '',
    published_at: toLocalInput(row.published_at),
  };
}

export function GoogleNewsBusinessEditor() {
  const [snapshots, setSnapshots] = useState<SnapshotRow[]>([]);
  const [selectedSnapshot, setSelectedSnapshot] = useState('');
  const [cards, setCards] = useState<CardDraft[]>([]);
  const [importJson, setImportJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSnapshots = useCallback(async (preferredId?: string) => {
    const { data, error: queryError } = await db.from('google_news_business_snapshots')
      .select('id,fetched_at,total_cards,source_url,status').order('fetched_at', { ascending: false }).limit(50);
    if (queryError) throw new Error(queryError.message);
    const rows = (data ?? []) as SnapshotRow[];
    setSnapshots(rows);
    const target = preferredId ?? (rows.some(row => row.id === selectedSnapshot) ? selectedSnapshot : rows[0]?.id ?? '');
    setSelectedSnapshot(target);
    if (!target) { setCards([]); return; }
    const { data: cardRows, error: cardError } = await db.from('google_news_business_cards')
      .select('id,card_order,lead_original_title').eq('snapshot_id', target).order('card_order');
    if (cardError) throw new Error(cardError.message);
    const cardIds = (cardRows ?? []).map((card: any) => card.id);
    const { data: articleRows, error: articleError } = cardIds.length
      ? await db.from('google_news_business_articles').select('*').in('card_id', cardIds).order('position')
      : { data: [], error: null };
    if (articleError) throw new Error(articleError.message);
    setCards((cardRows ?? []).map((card: any) => ({
      ...card,
      articles: (articleRows ?? []).filter((article: any) => article.card_id === card.id).map(toArticleDraft),
    })));
  }, [selectedSnapshot]);

  useEffect(() => {
    let active = true;
    loadSnapshots().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Gagal memuat snapshot.'); });
    return () => { active = false; };
  }, [loadSnapshots]);

  async function fetchLiveSnapshot() {
    const confirmed = window.confirm(
      'PENGAMBILAN LIVE GOOGLE NEWS BISNIS\\n\\nHalaman Google News Bisnis akan diambil melalui browser Firecrawl. Setiap scrape dapat menggunakan kredit Firecrawl pada akun yang API key-nya dikonfigurasi di Vercel Preview.\\n\\nHasil akan disimpan sebagai snapshot QA baru dan tidak mengubah Daily Digest atau SocioAPI. Lanjutkan?'
    );
    if (!confirmed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await fetchGoogleNewsBusinessSnapshot({ data: { confirmCredits: true } });
      await loadSnapshots(result.snapshotId);
      setNotice('Pengambilan live berhasil: ' + result.cardCount + ' card dan ' + result.articleCount + ' artikel tersimpan. Kredit Firecrawl: ' + (result.creditsUsed ?? 'tidak dilaporkan') + '.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pengambilan Google News gagal.');
    } finally { setBusy(false); }
  }

  async function importSnapshot() {
    setBusy(true); setError(''); setNotice('');
    try {
      const parsed: unknown = JSON.parse(importJson);
      const importedAt = new Date();
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('JSON harus berupa array card hasil extractor dan tidak boleh kosong.');
      const extracted = parsed as ExtractedCard[];
      const valid = extracted.filter(card => Array.isArray(card.articles) && card.articles.length > 0);
      if (!valid.length) throw new Error('Tidak ditemukan card dengan daftar articles.');
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error('Sesi login tidak ditemukan.');
      const { data: snapshot, error: snapshotError } = await db.from('google_news_business_snapshots').insert({
        user_id: auth.user.id, source_url: SOURCE_URL, source_name: 'Google News',
        category_name: 'Bisnis', status: 'success', total_cards: valid.length,
        extraction_metadata: { import_method: 'qa_extractor_json', imported_at: new Date().toISOString() },
      }).select('id').single();
      if (snapshotError) throw new Error(snapshotError.message);
      for (let index = 0; index < valid.length; index++) {
        const sourceCard = valid[index];
        if (!sourceCard) continue;
        const cardArticles = (sourceCard.articles ?? []).slice(0, 3);
        const { data: savedCard, error: cardError } = await db.from('google_news_business_cards').insert({
          snapshot_id: snapshot.id, user_id: auth.user.id, card_order: index + 1,
          google_cluster_url: sourceCard.moreCoverageUrl ?? null,
          lead_original_title: cardArticles[0]?.title ?? sourceCard.lead?.title ?? null,
        }).select('id').single();
        if (cardError) throw new Error(cardError.message);
        const rows = cardArticles.map((article, articleIndex) => ({
          snapshot_id: snapshot.id, card_id: savedCard.id, user_id: auth.user.id,
          position: articleIndex + 1,
          article_type: articleIndex === 0 ? 'google_lead' : 'google_related',
          original_title: article.title ?? '', original_url: article.url ?? '',
          original_publisher: article.publisher ?? '', original_published_at: normalizePublishedAt(article.publishedAt, importedAt),
          original_image_url: article.imageUrl && /^https?:\/\//i.test(article.imageUrl) ? article.imageUrl : null,
          image_url: article.imageUrl && /^https?:\/\//i.test(article.imageUrl) ? article.imageUrl : null,
          title: article.title ?? '', article_url: article.url ?? '',
          publisher: article.publisher ?? '', published_at: normalizePublishedAt(article.publishedAt, importedAt),
        }));
        if (rows.length) {
          const { error: articlesError } = await db.from('google_news_business_articles').insert(rows);
          if (articlesError) throw new Error(articlesError.message);
        }
      }
      setImportJson('');
      await loadSnapshots(snapshot.id);
      setNotice('Snapshot berhasil disimpan. Artikel #1–#3 siap diedit; artikel berikutnya ditambahkan manual.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengimpor hasil ekstraksi.');
    } finally { setBusy(false); }
  }

  function updateArticle(cardId: string, position: number, patch: Partial<ArticleDraft>) {
    setCards(current => current.map(card => card.id === cardId ? {
      ...card, articles: card.articles.map(article => article.position === position ? { ...article, ...patch } : article),
    } : card));
  }
  function addManualArticle(cardId: string) {
    setCards(current => current.map(card => {
      if (card.id !== cardId) return card;
      const nextPosition = Math.max(3, ...card.articles.map(article => article.position)) + 1;
      return { ...card, articles: [...card.articles, emptyManual(nextPosition)] };
    }));
  }
  function removeManualArticle(cardId: string, position: number) {
    setCards(current => current.map(card => card.id === cardId ? {
      ...card, articles: card.articles.filter(article => article.position !== position)
        .map((article, index) => ({ ...article, position: index + 1 })),
    } : card));
  }
  function restoreArticle(cardId: string, position: number) {
    setCards(current => current.map(card => card.id === cardId ? {
      ...card, articles: card.articles.map(article => article.position === position ? {
        ...article, title: article.original_title, article_url: article.original_url,
        publisher: article.original_publisher, published_at: toLocalInput(article.original_published_at),
      } : article),
    } : card));
  }

  async function saveCard(card: CardDraft) {
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Sesi login tidak ditemukan.');
      for (const article of card.articles) {
        if (!article.title.trim() || !article.article_url.trim()) throw new Error('Setiap artikel wajib memiliki judul dan URL.');
        let url: URL;
        try { url = new URL(article.article_url); } catch { throw new Error('URL artikel tidak valid.'); }
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('URL artikel harus menggunakan HTTP atau HTTPS.');
      }
      const retainedIds = card.articles.map(article => article.id).filter(Boolean);
      const deleteQuery = db.from('google_news_business_articles').delete().eq('card_id', card.id);
      const { error: deleteError } = retainedIds.length
        ? await deleteQuery.not('id', 'in', '(' + retainedIds.join(',') + ')')
        : await deleteQuery;
      if (deleteError) throw new Error(deleteError.message);
      for (const article of card.articles) {
        if (!article.title.trim() || !article.article_url.trim()) throw new Error('Setiap artikel wajib memiliki judul dan URL.');
        let url: URL;
        try { url = new URL(article.article_url); } catch { throw new Error('URL artikel tidak valid.'); }
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('URL artikel harus menggunakan HTTP atau HTTPS.');
        const values = {
          snapshot_id: selectedSnapshot, card_id: card.id, user_id: auth.user.id,
          position: article.position, article_type: article.article_type,
          original_title: article.original_title || null, original_url: article.original_url || null,
          original_publisher: article.original_publisher || null,
          original_published_at: article.original_published_at || null,
          original_image_url: article.original_image_url || null, image_url: article.image_url || null,
          title: article.title.trim(), article_url: article.article_url.trim(),
          publisher: article.publisher.trim() || null, published_at: toIso(article.published_at),
          is_edited: article.article_type !== 'manual' && (
            article.title !== article.original_title || article.article_url !== article.original_url ||
            article.publisher !== article.original_publisher || toIso(article.published_at) !== article.original_published_at
          ),
        };
        if (article.id) {
          const { error: updateError } = await db.from('google_news_business_articles').update(values).eq('id', article.id);
          if (updateError) throw new Error(updateError.message);
        } else {
          const { data: inserted, error: insertError } = await db.from('google_news_business_articles').insert(values).select('id').single();
          if (insertError) throw new Error(insertError.message);
          article.id = inserted.id;
        }
      }
      setNotice(`Card #${card.card_order} dan ${card.articles.length} artikel berhasil disimpan.`);
      await loadSnapshots(selectedSnapshot);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan card.');
    } finally { setBusy(false); }
  }

  return <section className="space-y-5">
    <div className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Google News Bisnis · Native card editor</h2>
          <p className="mt-1 text-sm text-muted-foreground">Snapshot tersimpan terpisah dari Article Store Apify. Editor ini tidak mengubah Daily Digest atau SocioAPI.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void fetchLiveSnapshot()} disabled={busy}><RefreshCw size={14} className="mr-2"/>{busy ? 'Mengambil…' : 'Ambil Berita Live'}</Button>
          <Button size="sm" variant="outline" onClick={() => void loadSnapshots().catch(cause => setError(String(cause)))} disabled={busy}><RefreshCw size={14} className="mr-2"/>Muat ulang</Button>
        </div>
      </div>
      <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
        <strong>Browser-backed live capture · QA</strong>
        <p className="mt-1 text-muted-foreground">Pengambilan menggunakan Firecrawl Browser API dengan halaman Google News Bisnis live. FIRECRAWL_API_KEY wajib tersedia di environment Preview Vercel. Setiap pengambilan dapat memakai kredit Firecrawl. Hanya tiga artikel pertama per card yang diambil otomatis.</p>
      </div>
      <label className="mt-4 block text-sm font-medium">Impor JSON dari extractor QA</label>
      <textarea value={importJson} onChange={event => setImportJson(event.target.value)} rows={5}
        placeholder="Tempel array cards dari extractGoogleNewsBusinessCards(page)…"
        className="mt-1 w-full rounded-md border bg-background p-3 font-mono text-xs"/>
      <Button className="mt-2" onClick={importSnapshot} disabled={busy || !importJson.trim()}><Upload size={15} className="mr-2"/>Simpan sebagai snapshot baru</Button>
    </div>

    <div className="flex flex-wrap items-center gap-3">
      <label className="text-sm font-medium" htmlFor="gnb-snapshot">Snapshot</label>
      <select id="gnb-snapshot" value={selectedSnapshot} onChange={event => { setSelectedSnapshot(event.target.value); void loadSnapshots(event.target.value).catch(cause => setError(String(cause))); }}
        className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm">
        <option value="">Belum ada snapshot</option>
        {snapshots.map(snapshot => <option key={snapshot.id} value={snapshot.id}>{new Date(snapshot.fetched_at).toLocaleString('id-ID')} · {snapshot.total_cards} card</option>)}
      </select>
    </div>

    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive"><AlertCircle size={16}/>{error}</div>}
    {notice && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-600/30 p-3 text-sm"><CheckCircle2 size={16}/>{notice}</div>}
    {!cards.length && <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Belum ada snapshot/card. Impor hasil extractor QA untuk mulai mengedit.</div>}

    {cards.map(card => <article key={card.id} className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Google News · Bisnis</p><h3 className="mt-1 font-semibold">Card #{card.card_order}</h3></div>
        <span className="rounded-full border px-2 py-1 text-xs">{card.articles.length} artikel</span>
      </div>
      <div className="mt-4 space-y-4">
        {card.articles.map(article => <div key={article.id ?? `new-${article.position}`} className="rounded-lg border p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">#{article.position} · {article.position === 1 ? 'Artikel utama Google News' : article.position === 2 ? 'Artikel terkait pertama' : article.position === 3 ? 'Artikel terkait kedua' : 'Artikel manual'}</p>
            <div className="flex gap-2">
              {article.article_type !== 'manual' && <Button size="sm" variant="ghost" onClick={() => restoreArticle(card.id, article.position)} disabled={busy}><RotateCcw size={13} className="mr-1"/>Pulihkan</Button>}
              {article.article_type === 'manual' && <Button size="sm" variant="ghost" onClick={() => removeManualArticle(card.id, article.position)} disabled={busy}><Trash2 size={13} className="mr-1"/>Hapus</Button>}
            </div>
          </div>
          <label className="block text-xs font-medium">Judul</label>
          <input value={article.title} onChange={event => updateArticle(card.id, article.position, { title: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"/>
          <label className="mt-3 block text-xs font-medium">URL artikel</label>
          <input value={article.article_url} onChange={event => updateArticle(card.id, article.position, { article_url: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"/>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><label className="block text-xs font-medium">Publisher</label><input value={article.publisher} onChange={event => updateArticle(card.id, article.position, { publisher: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"/></div>
            <div><label className="block text-xs font-medium">Waktu publikasi</label><input type="datetime-local" value={article.published_at} onChange={event => updateArticle(card.id, article.position, { published_at: event.target.value })} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"/></div>
          </div>
          {article.image_url && <img src={article.image_url} alt="Gambar artikel" className="mt-3 max-h-40 rounded-md object-cover" loading="lazy" />}
          {article.article_type !== 'manual' && <p className="mt-2 text-xs text-muted-foreground">Nilai asli tersimpan dan dapat dipulihkan kapan saja.</p>}
        </div>)}
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button size="sm" variant="outline" onClick={() => addManualArticle(card.id)} disabled={busy}><Plus size={14} className="mr-1"/>Tambah Artikel</Button>
        <Button size="sm" onClick={() => void saveCard(card)} disabled={busy}><Save size={14} className="mr-1"/>Simpan perubahan card</Button>
      </div>
    </article>)}
  </section>;
}
