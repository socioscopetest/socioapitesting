import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { asRecord, buildSearchUrl, creditsUsed } from '@/features/monitoring/data';

const discoverSchema = z.object({
  queryIds: z.array(z.string().min(1).max(80)).min(1).max(5),
  editionId: z.string().uuid(),
});
const importSchema = z.object({
  runId: z.string().uuid(),
  editionId: z.string().uuid(),
  selectedArticleIds: z.array(z.string().uuid()).min(1).max(100),
});

function parsePublished(value: unknown): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const normalized = typeof value === 'number' && Math.abs(value) < 1000000000000 ? value * 1000 : value;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function firstString(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) if (typeof record[key] === 'string' && (record[key] as string).trim()) return (record[key] as string).trim();
  return '';
}
function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, /authorization|api.?key|access.?token|refresh.?token|password|secret/i.test(key) ? '[REDACTED]' : redactSensitive(child)]));
}
function safeUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.toString() : null; } catch { return null; }
}

export const discoverSocioApiTopics = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => discoverSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const apiKey = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!apiKey) throw new Error('SOCIOAPI_API_KEY belum tersedia di environment server.');
    const geminiKey = process.env['GEMINI_API_KEY']?.trim();
    const model = process.env['GEMINI_MODEL']?.trim() || 'gemini-2.5-flash';
    if (!geminiKey) throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('GEMINI_MODEL tidak valid.');

    const { data: edition, error: editionError } = await db.from('digest_editions')
      .select('id,user_id').eq('id', data.editionId).eq('user_id', userId).single();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan.');
    const [{ data: queries, error: queryError }, { data: categories, error: categoryError }] = await Promise.all([
      db.from('digest_query_registry').select('id,category,subtopic,expression,is_active')
        .in('id', data.queryIds).eq('is_active', true),
      db.from('digest_categories').select('name').eq('edition_id', data.editionId).eq('user_id', userId).order('sort_order'),
    ]);
    if (queryError) throw new Error('Query Registry tidak dapat dibaca.');
    if (categoryError) throw new Error('Kategori Digest tidak dapat dibaca.');
    if (!queries || queries.length !== data.queryIds.length) throw new Error('Sebagian query tidak ditemukan atau sedang nonaktif.');
    const allowedCategories = (categories ?? []).map((item: any) => String(item.name));
    if (!allowedCategories.length) throw new Error('Buat edisi dan kategori Digest terlebih dahulu.');

    const windowEnd = new Date();
    const windowStart = new Date(windowEnd.getTime() - 24 * 60 * 60 * 1000);
    const { data: run, error: runError } = await db.from('digest_discovery_runs').insert({
      user_id: userId, status: 'running', query_ids: data.queryIds, model,
      window_start: windowStart.toISOString(), window_end: windowEnd.toISOString(),
    }).select('id').single();
    if (runError || !run) throw new Error('Tidak dapat membuat catatan discovery.');

    let totalCredits = 0;
    let creditKnown = false;
    const candidates: Array<Record<string, any>> = [];
    try {
      for (const query of queries as any[]) {
        if (candidates.length >= 120) break;
        const params = {
          keyword: query.expression,
          event_type: 'post',
          start_date: windowStart.toISOString().slice(0, 10),
          end_date: windowEnd.toISOString().slice(0, 10),
          sort_by: 'time',
          sort_order: 'desc',
          page: '1',
        };
        const url = buildSearchUrl(process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com', 'news', 'search_post', params);
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json', 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(30000), redirect: 'manual', cache: 'no-store',
        });
        const rawPayload = asRecord(await response.json().catch(() => ({})));
        const payload = asRecord(redactSensitive(rawPayload));
        const charge = creditsUsed({ http_status: response.status, payload });
        if (charge !== null) { totalCredits += charge; creditKnown = true; }
        const { error: historyError } = await db.from('monitoring_searches').insert({
          user_id: userId, platform: 'news', action: 'search_post', params_json: params,
          response_json: payload, http_status: response.status,
          credits_used: charge, result_count: response.ok && payload['status'] !== 'error' && Array.isArray(payload['data']) ? payload['data'].length : 0,
        });
        if (historyError) throw new Error('Riwayat pencarian SocioAPI gagal disimpan.');
        if (!response.ok || payload['status'] === 'error' || (typeof payload['status_code'] === 'number' && payload['status_code'] >= 400)) {
          throw new Error(`SocioAPI gagal untuk ${query.id} (HTTP ${response.status}): ${String(payload['message'] || 'respons error').slice(0, 180)}`);
        }
        const items = Array.isArray(payload['data']) ? payload['data'] : [];
        for (const raw of items) {
          if (candidates.length >= 120) break;
          const item = asRecord(raw);
          const published = parsePublished(item['published_at'] ?? item['publishedAt'] ?? item['published'] ?? item['created_at'] ?? item['date'] ?? item['timestamp']);
          if (!published || published < windowStart || published > windowEnd) continue;
          const title = firstString(item, ['title', 'headline', 'name']) || firstString(item, ['text', 'content', 'description', 'snippet']).slice(0, 300);
          if (!title) continue;
          const urlValue = firstString(item, ['url', 'article_url', 'link', 'source_url', 'permalink']);
          const articleUrl = safeUrl(urlValue);
          const domainObj = asRecord(item['domain']);
          const sourceObj = asRecord(item['source']);
          let domain = typeof item['domain'] === 'string' ? item['domain'] : String(domainObj['domain_name'] ?? domainObj['domain'] ?? domainObj['name'] ?? '');
          if (articleUrl) domain = new URL(articleUrl).hostname;
          domain = domain.toLowerCase().replace(/^www\./, '');
          const publisher = firstString(item, ['publisher', 'source_name']) || String(sourceObj['name'] ?? domainObj['publisher_name'] ?? domain ?? 'SocioAPI News');
          const key = articleUrl || `${title.toLowerCase()}|${publisher.toLowerCase()}|${published.toISOString()}`;
          if (candidates.some(row => row.dedupe_key === key)) continue;
          candidates.push({
            title: title.slice(0, 1000), article_url: articleUrl, publisher: publisher.slice(0, 250),
            domain: domain || null, published_at: published.toISOString(),
            snippet: firstString(item, ['text', 'content', 'description', 'snippet', 'summary']).slice(0, 3000),
            source_query_id: query.id, source_query_expression: query.expression,
            dedupe_key: key,
          });
        }
      }

      if (!candidates.length) {
        await db.from('digest_discovery_runs').update({ status: 'completed', credits_used: creditKnown ? totalCredits : null, candidate_count: 0, article_count: 0, topic_count: 0, completed_at: new Date().toISOString() }).eq('id', run.id);
        return { runId: run.id, candidateCount: 0, topicCount: 0, articleCount: 0, creditsUsed: creditKnown ? totalCredits : null, model };
      }

      const prompt = [
        'Anda adalah mesin pengelompokan berita untuk editor Indonesia.',
        'Kelompokkan hanya artikel yang membahas peristiwa, keputusan, atau isu spesifik yang sama. Kemiripan kata umum atau hanya kategori yang sama TIDAK cukup.',
        'Jangan pernah menggabungkan dua peristiwa berbeda. Jika ragu, pisahkan menjadi kelompok satu artikel.',
        'Setiap kelompok maksimal 4 artikel, idealnya dari domain/media berbeda. Jangan memasukkan artikel yang hanya menyebut kata kunci secara sepintas.',
        'Gunakan hanya kategori yang diizinkan. Beri setiap artikel skor relevansi 0-100 dan alasan singkat. Artikel dengan skor di bawah 80 tidak boleh dimasukkan.',
        'Kembalikan JSON saja: {"topics":[{"title":"...","category":"...","summary":"...","relevanceReason":"...","relevanceScore":90,"articles":[{"index":0,"relevanceScore":95,"reason":"..."}]}]}',
        'Kategori yang diizinkan: ' + JSON.stringify(allowedCategories),
        'Artikel: ' + JSON.stringify(candidates.map((item, index) => ({ index, title: item.title, publisher: item.publisher, domain: item['domain'], publishedAt: item['published_at'], snippet: item.snippet, query: item.source_query_id }))),
      ].join('\n\n');
      const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } }),
        signal: AbortSignal.timeout(90000), cache: 'no-store',
      });
      const aiPayload = await aiResponse.json().catch(() => null) as Record<string, any> | null;
      if (!aiResponse.ok) throw new Error(typeof aiPayload?.error?.message === 'string' ? aiPayload.error.message.slice(0, 300) : `Gemini HTTP ${aiResponse.status}`);
      const outputText = aiPayload?.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? '').join('');
      if (typeof outputText !== 'string' || !outputText.trim()) throw new Error('Gemini tidak menghasilkan hasil clustering JSON.');
      const parsed = JSON.parse(outputText);
      if (!Array.isArray(parsed.topics)) throw new Error('Format clustering Gemini tidak valid.');

      let topicCount = 0;
      let articleCount = 0;
      const assignedIndexes = new Set<number>();
      for (const [index, rawTopic] of parsed.topics.entries()) {
        const topic = asRecord(rawTopic);
        const title = typeof topic['title'] === 'string' ? topic['title'].trim().slice(0, 500) : '';
        const category = typeof topic['category'] === 'string' ? topic['category'] : '';
        const topicScore = Number(topic['relevanceScore']);
        if (!title || !allowedCategories.includes(category) || !Array.isArray(topic['articles']) || !Number.isFinite(topicScore) || topicScore < 80) continue;
        const selected: Array<{ candidate: Record<string, any>; score: number; reason: string }> = [];
        const usedIndexes = new Set<number>();
        const usedDomains = new Set<string>();
        for (const rawItem of topic['articles']) {
          const entry = asRecord(rawItem);
          const candidateIndex = Number(entry['index']);
          const score = Number(entry['relevanceScore']);
          if (!Number.isInteger(candidateIndex) || candidateIndex < 0 || candidateIndex >= candidates.length || score < 80 || usedIndexes.has(candidateIndex) || assignedIndexes.has(candidateIndex)) continue;
          const candidate = candidates[candidateIndex];
          if (!candidate || !Number.isFinite(score)) continue;
          const domainKey = String(candidate.domain || candidate.publisher).toLowerCase();
          if (usedDomains.has(domainKey)) continue;
          usedIndexes.add(candidateIndex); usedDomains.add(domainKey);
          selected.push({ candidate, score: Math.min(100, score), reason: String(entry['reason'] || '').slice(0, 500) });
          if (selected.length === 4) break;
        }
        if (!selected.length) continue;
        for (const candidateIndex of usedIndexes) assignedIndexes.add(candidateIndex);
        const { data: savedTopic, error: topicError } = await db.from('digest_discovery_topics').insert({
          run_id: run.id, user_id: userId, title, category,
          summary: typeof topic['summary'] === 'string' ? topic['summary'].slice(0, 1500) : '',
          relevance_reason: typeof topic['relevanceReason'] === 'string' ? topic['relevanceReason'].slice(0, 500) : '',
          relevance_score: Math.max(0, Math.min(100, topicScore)), sort_order: index + 1,
        }).select('id').single();
        if (topicError || !savedTopic) throw new Error('Gagal menyimpan kartu topik hasil clustering.');
        const rows = selected.map(({ candidate, score, reason }) => ({
          run_id: run.id, topic_id: savedTopic.id, user_id: userId,
          title: candidate.title, article_url: candidate.article_url, publisher: candidate.publisher,
          domain: candidate.domain, published_at: candidate.published_at, snippet: candidate.snippet,
          relevance_reason: reason, relevance_score: score,
          source_query_id: candidate.source_query_id, source_query_expression: candidate.source_query_expression,
        }));
        const { error: articleError } = await db.from('digest_discovery_articles').insert(rows);
        if (articleError) throw new Error('Gagal menyimpan sumber pada kartu topik.');
        topicCount++; articleCount += rows.length;
      }
      await db.from('digest_discovery_runs').update({
        status: 'completed', credits_used: creditKnown ? totalCredits : null,
        candidate_count: candidates.length, article_count: articleCount, topic_count: topicCount, completed_at: new Date().toISOString(),
      }).eq('id', run.id);
      return { runId: run.id, candidateCount: candidates.length, topicCount, articleCount, creditsUsed: creditKnown ? totalCredits : null, model };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Discovery gagal.';
      await db.from('digest_discovery_runs').update({ status: 'failed', error_message: message.slice(0, 1000), credits_used: creditKnown ? totalCredits : null, completed_at: new Date().toISOString() }).eq('id', run.id);
      throw new Error(message);
    }
  });

export const importSelectedDiscoverySources = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => importSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const [{ data: run, error: runError }, { data: edition, error: editionError }, { data: selected, error: selectedError }, { data: categories, error: categoriesError }] = await Promise.all([
      db.from('digest_discovery_runs').select('id,status').eq('id', data.runId).eq('user_id', userId).single(),
      db.from('digest_editions').select('id').eq('id', data.editionId).eq('user_id', userId).single(),
      db.from('digest_discovery_articles').select('id,topic_id,title,article_url,publisher,domain,published_at,snippet,source_query_id,source_query_expression,relevance_score').eq('run_id', data.runId).eq('user_id', userId).in('id', data.selectedArticleIds),
      db.from('digest_categories').select('id,name').eq('edition_id', data.editionId).eq('user_id', userId),
    ]);
    if (runError || !run || run.status !== 'completed') throw new Error('Hasil discovery tidak ditemukan atau belum selesai.');
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan.');
    if (selectedError || !selected?.length || selected.length !== new Set(data.selectedArticleIds).size) throw new Error('Sebagian sumber terpilih tidak valid.');
    if (categoriesError) throw new Error('Kategori Digest tidak dapat dibaca.');
    const topicIds = [...new Set(selected.map((item: any) => item.topic_id))];
    const { data: discoveryTopics, error: topicsError } = await db.from('digest_discovery_topics').select('id,title,summary,category').eq('run_id', data.runId).eq('user_id', userId).in('id', topicIds);
    if (topicsError) throw new Error('Kartu topik discovery tidak dapat dibaca.');
    const categoryByName = new Map((categories ?? []).map((item: any) => [String(item.name).toLowerCase(), item.id]));
    const grouped = new Map<string, any[]>();
    for (const article of selected) grouped.set(article.topic_id, [...(grouped.get(article.topic_id) ?? []), article]);
    for (const [topicId, rows] of grouped) if (rows.length > 4) throw new Error('Maksimal empat sumber dapat dipilih dalam satu kartu topik.');
    let imported = 0;
    for (const discoveryTopic of discoveryTopics ?? []) {
      const categoryId = categoryByName.get(String(discoveryTopic.category).toLowerCase());
      if (!categoryId) throw new Error(`Kategori "${discoveryTopic.category}" belum tersedia pada edisi. Tambahkan kategori tersebut di Step 2 terlebih dahulu.`);
      const { data: digestTopic, error: digestTopicError } = await db.from('digest_topics').insert({
        edition_id: data.editionId, category_id: categoryId, user_id: userId,
        title: discoveryTopic.title, summary: '', insight: '',
        sort_order: Date.now() % 1000000,
      }).select('id').single();
      if (digestTopicError || !digestTopic) throw new Error('Gagal membuat Topik Ide Pokok pada Step 2.');
      for (const article of grouped.get(discoveryTopic.id) ?? []) {
        const domain = String(article.domain ?? '').toLowerCase().replace(/^www\./, '') || null;
        const { data: registry } = domain ? await db.from('digest_source_domains').select('id,credibility_tier,publisher_name').eq('is_active', true).eq('domain', domain).maybeSingle() : { data: null };
        const url = article.article_url;
        const dedupeKey = url ? url.toLowerCase().replace(/\/$/, '') : `socioapi-discovery:${article.id}`;
        const { data: digestArticle, error: articleError } = await db.from('digest_articles').upsert({
          user_id: userId, source_type: 'socioapi', title: article.title, article_url: url,
          publisher: registry?.publisher_name || article.publisher, domain,
          published_at: article.published_at, body_text: article.snippet || '',
          credibility_tier: registry?.credibility_tier || 'unverified', domain_registry_id: registry?.id || null,
          dedupe_key: dedupeKey,
          raw_payload: { discovery_run_id: data.runId, discovery_topic_id: discoveryTopic.id, source_query_id: article.source_query_id, source_query_expression: article.source_query_expression, relevance_score: article.relevance_score },
        }, { onConflict: 'user_id,dedupe_key' }).select('id').single();
        if (articleError || !digestArticle) throw new Error('Gagal menyimpan artikel terpilih ke Article Pool.');
        const { error: linkError } = await db.from('digest_topic_sources').upsert({
          topic_id: digestTopic.id, article_id: digestArticle.id, user_id: userId, source_role: 'supporting',
        }, { onConflict: 'topic_id,article_id' });
        if (linkError) throw new Error('Gagal menautkan artikel ke Topik Ide Pokok.');
        await db.from('digest_discovery_articles').update({ digest_article_id: digestArticle.id }).eq('id', article.id).eq('user_id', userId);
        imported++;
      }
    }
    return { imported, topicCount: topicIds.length };
  });
