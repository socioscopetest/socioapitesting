import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { assertGeminiConfigured, generateGeminiText, getGeminiModel } from '@/integrations/gemini';

const categoryNames = [
  'Politik Nasional',
  'Hukum & Regulasi',
  'Ekonomi Nasional',
  'Investasi & Korporasi',
  'Energi & Komoditas',
  'Sosial',
  'Internasional',
] as const;

const suggestionSchema = z.object({
  categories: z.array(z.object({
    categoryName: z.enum(categoryNames),
    categoryKey: z.string().min(2).max(100),
    topics: z.array(z.object({
      title: z.string().trim().min(5).max(240),
      topicKey: z.string().min(2).max(160),
      articleIds: z.array(z.string().uuid()).min(1),
    })).min(1),
  })).max(7),
  unassignedArticleIds: z.array(z.string().uuid()).default([]),
});

function slug(value: string): string {
  return value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140);
}

function publisherKey(value: string): string {
  return value.toLowerCase().replace(/\.(co\.id|com|id)$/g, '').replace(/com$/g, '').replace(/[^a-z0-9]/g, '');
}

export const generateDigestTocSuggestions = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ editionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    assertGeminiConfigured();
    const db = context.supabase as any;
    const userId = context.userId;
    const model = getGeminiModel();

    const { data: edition, error: editionError } = await db.from('digest_editions')
      .select('id,status').eq('id', data.editionId).eq('user_id', userId).single();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');

    const [{ data: intakeRows, error: intakeError }, { data: googleRows, error: googleError }, { data: existingTopics, error: topicsError }] = await Promise.all([
      db.from('digest_article_intake').select('article_id,status')
        .eq('edition_id', edition.id).eq('user_id', userId).in('status', ['success','needs_review']).not('article_id','is',null),
      db.from('digest_google_news_articles').select('imported_article_id')
        .eq('edition_id', edition.id).eq('user_id', userId).not('imported_article_id','is',null),
      db.from('digest_topics').select('id').eq('edition_id', edition.id).eq('user_id', userId),
    ]);
    if (intakeError) throw new Error('Bahan Step 1 tidak dapat dibaca: ' + intakeError.message);
    if (googleError) throw new Error('Artikel terpilih Step 2 tidak dapat dibaca: ' + googleError.message);
    if (topicsError) throw new Error('Struktur TOC saat ini tidak dapat dibaca: ' + topicsError.message);

    const topicIds = (existingTopics ?? []).map((row: any) => row.id);
    const { data: linkedRows, error: linkedError } = topicIds.length
      ? await db.from('digest_topic_sources').select('article_id').eq('user_id', userId).in('topic_id', topicIds)
      : { data: [], error: null };
    if (linkedError) throw new Error('Sumber yang sudah ditautkan tidak dapat dibaca.');

    const articleIds = [...new Set([
      ...(intakeRows ?? []).map((row: any) => row.article_id),
      ...(googleRows ?? []).map((row: any) => row.imported_article_id),
      ...(linkedRows ?? []).map((row: any) => row.article_id),
    ].filter((id): id is string => typeof id === 'string'))];

    if (!articleIds.length) throw new Error('Belum ada bahan yang siap disusun. Tambahkan bahan di Step 1 atau pilih artikel Google News di Step 2 terlebih dahulu.');

    const [{ data: articles, error: articlesError }, { data: registry, error: registryError }] = await Promise.all([
      db.from('digest_articles')
        .select('id,title,article_url,publisher,domain,published_at,body_text,credibility_tier,domain_registry_id,source_type')
        .eq('user_id', userId).in('id', articleIds),
      db.from('digest_source_domains').select('id,domain,publisher_name,credibility_tier,scope')
        .eq('is_active', true),
    ]);
    if (articlesError) throw new Error('Article Pool tidak dapat dibaca: ' + articlesError.message);
    if (registryError) throw new Error('Master kredibilitas sumber tidak dapat dibaca.');

    const registryRows = registry ?? [];
    const normalizedArticles = (articles ?? []).map((article: any) => {
      const domain = String(article.domain ?? '').toLowerCase().replace(/^www\./, '');
      const publisher = publisherKey(String(article.publisher ?? '').trim());
      const match = registryRows.find((row: any) => row.scope === 'national' && domain && (domain === row.domain || domain.endsWith('.' + row.domain)))
        ?? registryRows.find((row: any) => row.scope === 'national' && publisher && publisherKey(String(row.publisher_name ?? '')) === publisher)
        ?? registryRows.find((row: any) => row.scope === 'national' && article.domain_registry_id && row.id === article.domain_registry_id);
      const tier = match?.credibility_tier ?? 'unverified';
      return {
        ...article,
        storedCredibilityTier: article.credibility_tier,
        storedDomainRegistryId: article.domain_registry_id,
        credibility_tier: tier,
        domain_registry_id: match?.id ?? null,
      };
    });

    // Resolve credibility only from active national registry rows, including Google News publisher labels.
    for (const article of normalizedArticles) {
      if (article.storedCredibilityTier !== article.credibility_tier || article.storedDomainRegistryId !== article.domain_registry_id) {
        const { error: tierUpdateError } = await db.from('digest_articles').update({
          credibility_tier: article.credibility_tier,
          domain_registry_id: article.domain_registry_id,
        }).eq('id', article.id).eq('user_id', userId);
        if (tierUpdateError) throw new Error('Gagal memperbarui klasifikasi kredibilitas sumber: ' + tierUpdateError.message);
      }
    }

    if (!normalizedArticles.some((article: any) => article.credibility_tier === 'tier_1')) {
      throw new Error('Belum ada sumber Tier 1 yang cocok dengan Master Sumber. Periksa domain atau nama media pada bahan Step 1/Step 2 sebelum menyusun TOC.');
    }

    const articlePayload = normalizedArticles.map((article: any) => ({
      id: article.id,
      title: String(article.title ?? '').slice(0, 1000),
      publisher: article.publisher,
      domain: article.domain,
      publishedAt: article.published_at,
      url: article.article_url,
      credibilityTier: article.credibility_tier,
      contentAvailable: String(article.body_text ?? '').trim().length >= 250,
      content: String(article.body_text ?? '').slice(0, 6500),
    }));

    const { data: run, error: runError } = await db.from('digest_toc_runs').insert({
      edition_id: edition.id,
      user_id: userId,
      status: 'running',
      provider: 'google_gemini',
      model,
      input_article_count: articlePayload.length,
      input_snapshot: { categoryRules: categoryNames, articles: articlePayload.map(({ content, ...item }: { content: string; [key: string]: unknown }) => item) },
    }).select('id').single();
    if (runError || !run) throw new Error(runError?.message ?? 'Tidak dapat mencatat proses penyusunan TOC.');

    try {
      const prompt = [
        'Anda adalah editor senior Daily Executive Digest berbahasa Indonesia.',
        'Tugas Anda hanya menyusun rancangan Table of Contents (TOC), bukan menulis ringkasan atau insight.',
        'Gunakan hanya tujuh kategori yang tersedia. Jangan membuat kategori lain dan jangan menampilkan kategori yang tidak memiliki bahan relevan.',
        'Kategori yang tersedia: ' + categoryNames.join(' | '),
        'Kelompokkan artikel yang membahas peristiwa atau isu pokok yang sama ke satu Topik Ide Pokok. Judul topik harus merangkum isu, bukan menyalin satu judul berita.',
        'Setiap artikel hanya boleh masuk ke satu Topik Ide Pokok utama. Artikel yang tidak cukup relevan harus dimasukkan ke unassignedArticleIds.',
        'Jangan mengarang fakta. Gunakan judul, penerbit, tanggal, URL, dan isi artikel yang disediakan. Headline tanpa isi artikel harus dianggap sebagai bahan dengan konten belum terverifikasi.',
        'Setiap topik yang diusulkan harus memiliki minimal satu artikel Tier 1 nasional. Jika tidak tersedia, jangan membuat topik tersebut; masukkan artikel terkait ke unassignedArticleIds.',
        'Pertahankan semua referensi dengan mengembalikan articleIds persis seperti ID masukan. Jangan membuat ID baru.',
        'Kembalikan JSON saja dengan bentuk {"categories":[{"categoryName":"Ekonomi Nasional","categoryKey":"ekonomi-nasional","topics":[{"title":"...","topicKey":"ekonomi-nasional-...","articleIds":["UUID"]}]}],"unassignedArticleIds":["UUID"]}.',
        JSON.stringify(articlePayload),
      ].join('\n\n');

      const result = await generateGeminiText({
        prompt,
        timeoutMs: 90000,
        maxOutputTokens: 8192,
      });
      const parsed = suggestionSchema.parse(JSON.parse(result.text));
      const knownIds = new Set<string>(articlePayload.map((item: any) => String(item.id)));
      const assigned = new Set<string>();
      const tierById = new Map<string, string>(articlePayload.map((item: any) => [item.id, item.credibilityTier] as [string, string]));
      const topicKeys = new Set<string>();
      for (const category of parsed.categories) {
        if (slug(category.categoryName) !== slug(category.categoryKey)) {
          throw new Error('AI mengembalikan kunci kategori yang tidak konsisten.');
        }
        for (const topic of category.topics) {
          if (!topic.topicKey.startsWith(slug(category.categoryName) + '-')) {
            throw new Error('AI mengembalikan kunci topik yang tidak sesuai kategori.');
          }
          if (topicKeys.has(topic.topicKey)) throw new Error('AI mengembalikan kunci Topik Ide Pokok duplikat.');
          topicKeys.add(topic.topicKey);
          if (!topic.articleIds.some(id => tierById.get(id) === 'tier_1')) {
            throw new Error('Setiap topik yang disarankan wajib memiliki minimal satu sumber Tier 1. Periksa master sumber atau pilih bahan tambahan.');
          }
          for (const articleId of topic.articleIds) {
            if (!knownIds.has(articleId)) throw new Error('AI merujuk artikel yang tidak termasuk dalam bahan edisi ini.');
            if (assigned.has(articleId)) throw new Error('AI menempatkan satu artikel pada lebih dari satu topik utama.');
            assigned.add(articleId);
          }
        }
      }
      for (const articleId of parsed.unassignedArticleIds) {
        if (!knownIds.has(articleId)) throw new Error('AI mengembalikan artikel yang tidak dikenal.');
        if (assigned.has(articleId)) throw new Error('Artikel tercatat sebagai topik sekaligus tidak terkelompok.');
        assigned.add(articleId);
      }
      const missing = [...knownIds].filter(id => !assigned.has(id));
      if (missing.length) throw new Error('AI belum mengembalikan seluruh referensi artikel. Jalankan analisis ulang.');

      const suggestions = {
        categories: parsed.categories,
        unassignedArticleIds: parsed.unassignedArticleIds,
        articleCount: articlePayload.length,
        assignedArticleCount: assigned.size - parsed.unassignedArticleIds.length,
      };
      const { error: saveError } = await db.from('digest_toc_runs').update({
        status: 'succeeded',
        suggestions,
        completed_at: new Date().toISOString(),
      }).eq('id', run.id).eq('user_id', userId);
      if (saveError) throw new Error('Saran TOC berhasil dibuat tetapi gagal disimpan: ' + saveError.message);
      return { runId: run.id, model: result.model, suggestions };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Analisis TOC gagal.';
      await db.from('digest_toc_runs').update({
        status: 'failed',
        error_message: message.slice(0, 1000),
        completed_at: new Date().toISOString(),
      }).eq('id', run.id).eq('user_id', userId);
      throw new Error(message);
    }
  });
