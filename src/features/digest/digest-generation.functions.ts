import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { assertOpenAIConfigured, generateOpenAIJson, getOpenAIModel } from '@/integrations/openai';

const inputSchema = z.object({
  editionId: z.string().uuid(),
  topicId: z.string().uuid(),
  feedback: z.string().trim().max(4000).optional(),
});
const generatedSchema = z.object({
  topicId: z.string().uuid(),
  summary: z.string().trim().min(1).max(12000),
  insight: z.string().trim().min(1).max(8000),
  sourceIds: z.array(z.string().uuid()).min(1),
});
const countWords = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

export const generateDigestTopic = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    assertOpenAIConfigured();
    const model = getOpenAIModel();
    const db = context.supabase as any;
    const userId = context.userId;

    const { data: edition, error: editionError } = await db.from('digest_editions')
      .select('id,status,title,edition_date')
      .eq('id', data.editionId).eq('user_id', userId).single();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');
    if (edition.status !== 'confirmed' && edition.status !== 'ready') {
      throw new Error('Konfirmasi TOC di Step 3 harus diselesaikan sebelum AI dijalankan.');
    }

    const [{ data: topic, error: topicError }, { data: categories, error: categoriesError }] = await Promise.all([
      db.from('digest_topics').select('id,edition_id,category_id,title,summary,insight,editorial_status')
        .eq('id', data.topicId).eq('edition_id', edition.id).eq('user_id', userId).single(),
      db.from('digest_categories').select('id,name,sort_order')
        .eq('edition_id', edition.id).eq('user_id', userId).order('sort_order'),
    ]);
    if (topicError || !topic) throw new Error('Topik tidak ditemukan pada edisi ini.');
    if (categoriesError) throw new Error('Kategori Digest tidak dapat dibaca.');
    const category = (categories ?? []).find((item: any) => item.id === topic.category_id);
    if (!category) throw new Error('Kategori induk topik tidak ditemukan.');

    const { data: links, error: linksError } = await db.from('digest_topic_sources')
      .select('topic_id,article_id,digest_articles!digest_topic_sources_article_owner_fk(id,title,article_url,publisher,domain,published_at,body_text,credibility_tier)')
      .eq('user_id', userId).eq('topic_id', topic.id);
    if (linksError) throw new Error('Sumber topik tidak dapat dibaca: ' + linksError.message);

    const sources = (links ?? []).map((link: any) => link.digest_articles).filter(Boolean);
    if (!sources.length) throw new Error('Topik ini belum memiliki sumber berita.');
    const hasUsableTier1 = sources.some((source: any) =>
      source.credibility_tier === 'tier_1'
      && typeof source.body_text === 'string'
      && source.body_text.trim().length >= 250
    );
    if (!hasUsableTier1) {
      throw new Error('Minimal satu sumber Tier 1 harus memiliki isi artikel sekurang-kurangnya 250 karakter sebelum AI dijalankan.');
    }

    const sourcePayload = sources.map((source: any) => ({
      id: source.id,
      title: String(source.title ?? '').slice(0, 1000),
      publisher: source.publisher,
      domain: source.domain,
      url: source.article_url,
      publishedAt: source.published_at,
      credibilityTier: source.credibility_tier,
      contentAvailable: typeof source.body_text === 'string' && source.body_text.trim().length >= 250,
      content: String(source.body_text ?? '').slice(0, 12000),
    }));

    const { data: run, error: runError } = await db.from('digest_generation_runs').insert({
      edition_id: edition.id,
      topic_id: topic.id,
      user_id: userId,
      status: 'running',
      provider: 'openai',
      model,
      feedback: data.feedback || null,
      input_snapshot: { category: category.name, topic: { id: topic.id, title: topic.title }, sources: sourcePayload },
      started_at: new Date().toISOString(),
    }).select('id').single();
    if (runError || !run) throw new Error(runError?.message ?? 'Tidak dapat mencatat proses AI.');

    try {
      const prompt = [
        'Anda adalah editor senior Daily Executive Digest untuk pembaca eksekutif di Indonesia.',
        'Tulis HANYA satu Topik Ide Pokok. Jangan membuat kategori atau topik baru.',
        'HASIL WAJIB memiliki dua bagian teks berbahasa Indonesia profesional:',
        '1) summary: Ringkasan 150–250 kata, 2–3 paragraf. Jelaskan apa yang terjadi, fakta dan data penting, pihak yang terlibat, serta perkembangan/kronologi bila tersedia.',
        '2) insight: Insight 100–150 kata, 1–2 paragraf. Jelaskan signifikansi, implikasi, risiko/peluang, dan hal yang perlu dipantau. Jangan mengulang ringkasan.',
        'Gunakan gaya Executive Brief: padat, jelas, objektif, lugas, tanpa pembukaan generik atau kesimpulan bertele-tele.',
        'Jangan mengarang angka, tanggal, nama, kutipan, sebab-akibat, atau fakta. Pisahkan fakta sumber dari analisis. Jika bukti tidak cukup, tulis lebih singkat dan jelaskan keterbatasan; jangan mengisi panjang dengan dugaan.',
        'Gunakan hanya isi artikel yang disediakan. Jangan menggunakan pengetahuan luar atau membuat URL/sumber baru.',
        'sourceIds harus berisi ID artikel yang benar-benar mendukung tulisan. Jangan mengembalikan ID selain yang diberikan.',
        'Kembalikan JSON valid saja: {"topicId":"UUID","summary":"...","insight":"...","sourceIds":["UUID"]}.',
        'Kategori: ' + category.name,
        'Topik Ide Pokok: ' + topic.title,
        data.feedback ? 'Arahan tambahan pengguna: ' + data.feedback : '',
        'Artikel sumber:',
        JSON.stringify(sourcePayload),
      ].filter(Boolean).join('\n\n');

      const result = await generateOpenAIJson<z.infer<typeof generatedSchema>>({
        userId,
        registryDb: context.supabase,
        prompt,
        systemInstruction: 'Anda adalah editor senior Daily Executive Digest untuk pembaca eksekutif di Indonesia. Ikuti instruksi editorial dan hasilkan hanya objek JSON sesuai skema.',
        schemaName: 'digest_topic_generation',
        schema: {
          type: 'object',
          properties: {
            topicId: { type: 'string', description: 'UUID topik yang sedang diproses.' },
            summary: { type: 'string', description: 'Ringkasan eksekutif dalam bahasa Indonesia.' },
            insight: { type: 'string', description: 'Insight eksekutif dalam bahasa Indonesia.' },
            sourceIds: { type: 'array', items: { type: 'string' }, description: 'UUID artikel sumber yang mendukung tulisan.' },
          },
          required: ['topicId', 'summary', 'insight', 'sourceIds'],
          additionalProperties: false,
        },
        timeoutMs: 90000,
        maxOutputTokens: 4096,
      });
      const parsed = generatedSchema.parse(result.data);
      if (parsed.topicId !== topic.id) throw new Error('AI mengembalikan ID topik yang tidak sesuai.');
      const allowedSourceIds = new Set(sources.map((source: any) => source.id));
      if (parsed.sourceIds.some(id => !allowedSourceIds.has(id))) throw new Error('AI merujuk sumber yang tidak terhubung ke topik ini.');
      const summaryWords = countWords(parsed.summary);
      const insightWords = countWords(parsed.insight);
      if (summaryWords < 100 || summaryWords > 300) throw new Error(`Ringkasan AI berjumlah ${summaryWords} kata; target 150–250 kata. Regenerasi dengan arahan yang lebih spesifik.`);
      if (insightWords < 70 || insightWords > 180) throw new Error(`Insight AI berjumlah ${insightWords} kata; target 100–150 kata. Regenerasi dengan arahan yang lebih spesifik.`);

      const { count, error: countError } = await db.from('digest_generation_versions')
        .select('id', { count: 'exact', head: true })
        .eq('topic_id', topic.id).eq('user_id', userId);
      if (countError) throw new Error('Riwayat versi topik tidak dapat dibaca.');
      const versionNumber = (count ?? 0) + 1;
      const { data: version, error: versionError } = await db.from('digest_generation_versions').insert({
        edition_id: edition.id,
        topic_id: topic.id,
        user_id: userId,
        generation_run_id: run.id,
        version_number: versionNumber,
        summary: parsed.summary,
        insight: parsed.insight,
        source_ids: parsed.sourceIds,
        status: 'draft',
      }).select('id,version_number,status,summary,insight,source_ids,created_at').single();
      if (versionError || !version) throw new Error(versionError?.message ?? 'Hasil AI gagal disimpan sebagai versi baru.');

      const output = { topicId: topic.id, versionId: version.id, summaryWords, insightWords, sourceIds: parsed.sourceIds };
      const { error: updateRunError } = await db.from('digest_generation_runs')
        .update({ status: 'succeeded', output_snapshot: output, completed_at: new Date().toISOString() })
        .eq('id', run.id).eq('user_id', userId);
      if (updateRunError) throw new Error('Versi AI tersimpan, tetapi status proses gagal diperbarui.');
      const { error: editionUpdateError } = await db.from('digest_editions').update({
        status: 'confirmed', generated_at: null, updated_at: new Date().toISOString(),
      }).eq('id', edition.id).eq('user_id', userId);
      if (editionUpdateError) throw new Error('Versi AI tersimpan, tetapi status edisi gagal diperbarui.');
      return { runId: run.id, version, model: result.model, summaryWords, insightWords };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Generasi AI gagal.';
      await db.from('digest_generation_runs')
        .update({ status: 'failed', error_message: message.slice(0, 1000), completed_at: new Date().toISOString() })
        .eq('id', run.id).eq('user_id', userId);
      throw new Error(message);
    }
  });
