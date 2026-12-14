import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const inputSchema = z.object({ editionId: z.string().uuid(), feedback: z.string().max(4000).optional() });
const generatedSchema = z.object({
  topics: z.array(z.object({
    topicId: z.string().uuid(),
    summaryBullets: z.array(z.string().min(1).max(1600)).min(3).max(7),
    insightBullets: z.array(z.string().min(1).max(1600)).min(3).max(7),
    sourceIds: z.array(z.string().uuid()).min(1),
  })).min(1),
});

export const generateConfirmedDigest = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const apiKey = process.env['GEMINI_API_KEY']?.trim();
    const model = process.env['GEMINI_MODEL']?.trim() || 'gemini-3.5-flash-lite';
    if (!apiKey) throw new Error('GEMINI_API_KEY belum tersedia pada environment server.');
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('GEMINI_MODEL tidak valid.');

    const db = context.supabase as any;
    const userId = context.userId;
    const { data: edition, error: editionError } = await db.from('digest_editions').select('*').eq('id', data.editionId).eq('user_id', userId).single();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');
    if (edition.status !== 'confirmed' && edition.status !== 'ready') throw new Error('Konfirmasi pengelompokan topik harus diselesaikan sebelum AI dijalankan.');

    const { data: categories, error: categoriesError } = await db.from('digest_categories').select('*').eq('edition_id', edition.id).eq('user_id', userId).order('sort_order');
    if (categoriesError) throw new Error(categoriesError.message);
    const { data: topics, error: topicsError } = await db.from('digest_topics').select('*').eq('edition_id', edition.id).eq('user_id', userId).order('sort_order');
    if (topicsError) throw new Error(topicsError.message);
    if ((categories ?? []).length < 3) throw new Error('Satu edisi wajib memiliki minimal tiga kategori.');
    for (const category of categories ?? []) if (!(topics ?? []).some((topic: any) => topic.category_id === category.id)) throw new Error(`Kategori "${category.name}" belum memiliki Topik Ide Pokok.`);

    const topicIds = (topics ?? []).map((topic: any) => topic.id);
    const { data: links, error: linksError } = topicIds.length
      ? await db.from('digest_topic_sources').select('topic_id,article_id,digest_articles!digest_topic_sources_article_owner_fk(id,title,article_url,publisher,domain,published_at,body_text,credibility_tier)').in('topic_id', topicIds)
      : { data: [], error: null };
    if (linksError) throw new Error(linksError.message);
    const sourceByTopic = new Map<string, any[]>();
    for (const link of links ?? []) {
      const article = link.digest_articles;
      if (!article) continue;
      sourceByTopic.set(link.topic_id, [...(sourceByTopic.get(link.topic_id) ?? []), article]);
    }
    for (const topic of topics ?? []) {
      const sources = sourceByTopic.get(topic.id) ?? [];
      if (!sources.some((source: any) => source.credibility_tier === 'tier_1')) throw new Error(`Topik "${topic.title}" belum memiliki minimal satu sumber Tier 1.`);
      if (!sources.some((source: any) => typeof source.body_text === 'string' && source.body_text.trim().length >= 250)) throw new Error(`Topik "${topic.title}" belum memiliki isi artikel yang cukup. Ambil isi berita dari minimal satu sumber sebelum menjalankan AI.`);
    }

    const sourcePayload = (topics ?? []).map((topic: any) => ({
      topicId: topic.id,
      topicTitle: topic.title,
      category: (categories ?? []).find((category: any) => category.id === topic.category_id)?.name,
      sources: (sourceByTopic.get(topic.id) ?? []).map((source: any) => ({
        id: source.id, title: source.title, publisher: source.publisher, domain: source.domain,
        url: source.article_url, publishedAt: source.published_at,
        credibilityTier: source.credibility_tier,
        content: String(source.body_text ?? '').slice(0, 12000),
      })),
    }));

    const { data: run, error: runError } = await db.from('digest_generation_runs').insert({
      edition_id: edition.id, user_id: userId, status: 'running', provider: 'google_gemini', model,
      feedback: data.feedback ?? null, input_snapshot: { categories, topics: sourcePayload }, started_at: new Date().toISOString(),
    }).select('id').single();
    if (runError || !run) throw new Error(runError?.message ?? 'Tidak dapat membuat generation run.');

    try {
      const prompt = [
        'Anda adalah editor Daily Executive Digest berbahasa Indonesia.',
        'Tulis setiap Topik Ide Pokok sebagai Ringkasan faktual dan Insight analitis yang terpisah.',
        'Ringkasan berisi 4-6 butir fakta yang benar-benar didukung artikel sumber. Insight berisi 3-5 butir implikasi, konteks, risiko, peluang, atau hal yang perlu dipantau; jangan mengulang ringkasan.',
        'Jangan mengarang angka, kutipan, tanggal, nama, sebab-akibat, atau fakta. Jika bahan tidak cukup, nyatakan keterbatasannya.',
        'Gunakan hanya artikel yang diberikan. Jangan menambahkan sumber atau URL baru. Setiap topicId harus dikembalikan tepat satu kali.',
        'Kembalikan JSON saja dengan bentuk {"topics":[{"topicId":"UUID","summaryBullets":["..."],"insightBullets":["..."],"sourceIds":["UUID"]}]}',
        data.feedback ? `Arahan revisi pengguna: ${data.feedback}` : '',
        JSON.stringify(sourcePayload),
      ].filter(Boolean).join('\n\n');
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }),
        signal: AbortSignal.timeout(90000), cache: 'no-store',
      });
      const payload = await response.json().catch(() => null) as Record<string, any> | null;
      if (!response.ok) throw new Error(typeof payload?.['error']?.message === 'string' ? payload['error'].message.slice(0,500) : `Gemini HTTP ${response.status}`);
      const text = payload?.['candidates']?.[0]?.content?.parts?.map((part: any) => part.text ?? '').join('');
      if (typeof text !== 'string' || !text.trim()) throw new Error('Gemini tidak mengembalikan konten JSON.');
      const parsed = generatedSchema.parse(JSON.parse(text));
      if (parsed.topics.length !== (topics ?? []).length) throw new Error('Hasil AI tidak mencakup seluruh Topik Ide Pokok.');
      const generatedTopicIds = new Set(parsed.topics.map(item => item.topicId));
      if (generatedTopicIds.size !== topicIds.length || topicIds.some((id: string) => !generatedTopicIds.has(id))) throw new Error('Hasil AI memiliki topik duplikat atau tidak mencakup seluruh Topik Ide Pokok.');
      const validTopicIds = new Set(topicIds);
      for (const item of parsed.topics) {
        if (!validTopicIds.has(item.topicId)) throw new Error('AI mengembalikan topicId yang tidak dikenal.');
        const allowedSourceIds = new Set((sourceByTopic.get(item.topicId) ?? []).map((source: any) => source.id));
        if (item.sourceIds.some(id => !allowedSourceIds.has(id))) throw new Error('AI merujuk sumber yang tidak terhubung ke topik tersebut.');
        const { error: updateError } = await db.from('digest_topics').update({
          summary: item.summaryBullets.map(value => `• ${value}`).join('\n'),
          insight: item.insightBullets.map(value => `• ${value}`).join('\n'),
          editorial_status: 'generated', updated_at: new Date().toISOString(),
        }).eq('id', item.topicId).eq('user_id', userId);
        if (updateError) throw new Error(updateError.message);
      }
      const output = { topics: parsed.topics };
      await db.from('digest_generation_runs').update({ status: 'succeeded', output_snapshot: output, completed_at: new Date().toISOString() }).eq('id', run.id);
      await db.from('digest_editions').update({ status: 'ready', generated_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', edition.id).eq('user_id', userId);
      return { runId: run.id, model, topicCount: parsed.topics.length };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'AI generation gagal.';
      await db.from('digest_generation_runs').update({ status: 'failed', error_message: message.slice(0,1000), completed_at: new Date().toISOString() }).eq('id', run.id);
      throw new Error(message);
    }
  });
