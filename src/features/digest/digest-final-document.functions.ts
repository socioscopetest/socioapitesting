import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const getInput = z.object({ editionId: z.string().uuid() });
const saveInput = z.object({
  editionId: z.string().uuid(),
  title: z.string().trim().min(1).max(300),
  contentHtml: z.string().max(500000),
  tocData: z.object({ items: z.array(z.object({
    id: z.string().uuid(),
    label: z.string().trim().min(1).max(300),
    topics: z.array(z.object({ id: z.string().uuid(), label: z.string().trim().min(1).max(300) })),
  })) }),
  sourceFingerprint: z.string().min(1).max(128),
  baseUpdatedAt: z.string().datetime().nullable(),
});

type DigestCategory = { id: string; name: string; sort_order: number };
type DigestTopic = { id: string; category_id: string; title: string; sort_order: number };
type DigestVersion = { id: string; topic_id: string; version_number: number; status: string; summary: string; insight: string; source_ids: string[]; approved_at: string | null };

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] as string);
}

function sanitizeEditorHtml(input: string) {
  return input
    .replace(/<(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*\/?\s*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*("|')\s*(javascript:|data:)[\s\S]*?\2/gi, '')
    .replace(/<\/?([a-z0-9-]+)\b([^>]*)>/gi, (tag, name: string, attributes: string) => {
      const allowed = new Set(['p','br','div','span','h1','h2','h3','h4','strong','b','em','i','u','s','ul','ol','li','blockquote','a','hr']);
      const normalized = name.toLowerCase();
      if (!allowed.has(normalized)) return '';
      if (tag.startsWith('</')) return `</${normalized}>`;
      const id = attributes.match(/\bid\s*=\s*("|')([a-z0-9_-]+)\1/i)?.[2];
      const href = attributes.match(/\bhref\s*=\s*("|')(https:\/\/[^"'\s]+|mailto:[^"'\s]+)\1/i)?.[2];
      const title = attributes.match(/\btitle\s*=\s*("|')([^"']*)\1/i)?.[2];
      const safe = [id ? `id="${escapeHtml(id)}"` : '', href ? `href="${escapeHtml(href)}" rel="noopener noreferrer"` : '', title ? `title="${escapeHtml(title)}"` : ''].filter(Boolean).join(' ');
      return `<${normalized}${safe ? ' ' + safe : ''}>`;
    });
}

async function readApprovedSource(db: any, editionId: string, userId: string) {
  const [{ data: edition, error: editionError }, { data: categories, error: categoryError }, { data: topics, error: topicError }, { data: versions, error: versionError }] = await Promise.all([
    db.from('digest_editions').select('id,user_id,title,edition_date,status').eq('id', editionId).eq('user_id', userId).single(),
    db.from('digest_categories').select('id,name,sort_order').eq('edition_id', editionId).eq('user_id', userId).order('sort_order'),
    db.from('digest_topics').select('id,category_id,title,sort_order').eq('edition_id', editionId).eq('user_id', userId).order('sort_order'),
    db.from('digest_generation_versions').select('id,topic_id,version_number,status,summary,insight,source_ids,approved_at').eq('edition_id', editionId).eq('user_id', userId).order('version_number', { ascending: false }),
  ]);
  if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');
  if (categoryError || topicError || versionError) throw new Error('Struktur atau hasil Step 4 tidak dapat dibaca.');
  if (edition.status !== 'ready') throw new Error('Step 5 hanya dapat dibuka setelah seluruh topik Step 4 disetujui.');

  const categoryRows = (categories ?? []) as DigestCategory[];
  const topicRows = (topics ?? []) as DigestTopic[];
  const versionRows = (versions ?? []) as DigestVersion[];
  if (!topicRows.length) throw new Error('Edisi belum memiliki Topik Ide Pokok.');
  const latestByTopic = new Map<string, DigestVersion>();
  for (const version of versionRows) {
    if (!latestByTopic.has(version.topic_id)) latestByTopic.set(version.topic_id, version);
  }
  const missing = topicRows.filter(topic => latestByTopic.get(topic.id)?.status !== 'approved');
  if (missing.length) throw new Error('Masih ada topik yang versi terbarunya belum disetujui di Step 4.');

  const snapshotTopics = topicRows.map(topic => {
    const version = latestByTopic.get(topic.id)!;
    return { topicId: topic.id, versionId: version.id, versionNumber: version.version_number, sourceIds: version.source_ids ?? [] };
  });
  const fingerprint = createHash('sha256').update(JSON.stringify(snapshotTopics)).digest('hex');
  const sourceIds = [...new Set(snapshotTopics.flatMap(item => item.sourceIds))];
  const { data: articles, error: articleError } = sourceIds.length
    ? await db.from('digest_articles').select('id,title,article_url,publisher,domain,credibility_tier,published_at').eq('user_id', userId).in('id', sourceIds)
    : { data: [], error: null };
  if (articleError) throw new Error('Referensi sumber berita tidak dapat dibaca.');
  const articleById = new Map((articles ?? []).map((article: any) => [article.id, article]));
  const contentParts = [
    `<h1 id="digest-title">${escapeHtml(edition.title || 'DIGEST HARIAN')}</h1>`,
    `<p id="digest-date">${escapeHtml(edition.edition_date || '')}</p>`,
  ];
  const tocItems = categoryRows.map(category => {
    const categoryTopics = topicRows.filter(topic => topic.category_id === category.id);
    contentParts.push(`<h2 id="category-${category.id}">${escapeHtml(category.name)}</h2>`);
    const tocTopics = categoryTopics.map(topic => {
      const version = latestByTopic.get(topic.id)!;
      contentParts.push(`<h3 id="topic-${topic.id}">${escapeHtml(topic.title)}</h3>`);
      contentParts.push('<h4>Ringkasan</h4>');
      contentParts.push(version.summary.split(/\n\s*\n/).map((paragraph: string) => `<p>${escapeHtml(paragraph)}</p>`).join(''));
      contentParts.push('<h4>Insight</h4>');
      contentParts.push(version.insight.split(/\n\s*\n/).map((paragraph: string) => `<p>${escapeHtml(paragraph)}</p>`).join(''));
      const references = (version.source_ids ?? []).map(id => articleById.get(id)).filter(Boolean) as any[];
      if (references.length) {
        contentParts.push('<h4>Referensi</h4><ol>');
        for (const source of references) {
          const label = `${source.publisher || source.domain || 'Media'} — ${source.title}`;
          contentParts.push(`<li>${source.article_url ? `<a href="${escapeHtml(source.article_url)}">${escapeHtml(label)}</a>` : escapeHtml(label)} ${source.credibility_tier ? `<span>(${escapeHtml(source.credibility_tier)})</span>` : ''}</li>`);
        }
        contentParts.push('</ol>');
      }
      return { id: topic.id, label: topic.title };
    });
    return { id: category.id, label: category.name, topics: tocTopics };
  });
  return {
    edition,
    categories: categoryRows,
    topics: topicRows,
    snapshot: { topics: snapshotTopics },
    fingerprint,
    tocData: { items: tocItems },
    initialHtml: contentParts.join('\n'),
  };
}

export const getDigestFinalDocument = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => getInput.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const source = await readApprovedSource(db, data.editionId, userId);
    const { data: existing, error: existingError } = await db.from('digest_final_documents')
      .select('id,edition_id,user_id,title,content_html,toc_data,source_snapshot,source_fingerprint,updated_at,created_at')
      .eq('edition_id', data.editionId).eq('user_id', userId).maybeSingle();
    if (existingError) throw new Error('Dokumen final tidak dapat dimuat.');
    if (existing) {
      return { document: existing, sourceChanged: existing.source_fingerprint !== source.fingerprint };
    }
    const { data: created, error: createError } = await db.from('digest_final_documents').insert({
      edition_id: data.editionId,
      user_id: userId,
      title: source.edition.title || 'Daily Executive Digest',
      content_html: source.initialHtml,
      toc_data: source.tocData,
      source_snapshot: source.snapshot,
      source_fingerprint: source.fingerprint,
    }).select('id,edition_id,user_id,title,content_html,toc_data,source_snapshot,source_fingerprint,updated_at,created_at').single();
    if (createError || !created) throw new Error('Dokumen final gagal dibuat.');
    return { document: created, sourceChanged: false };
  });

export const saveDigestFinalDocument = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveInput.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const source = await readApprovedSource(db, data.editionId, userId);
    if (source.fingerprint !== data.sourceFingerprint) {
      throw new Error('Sumber Step 4 berubah. Simpan dibatalkan agar dokumen final tidak menimpa konten berdasarkan versi lama.');
    }
    const { data: existing, error: existingError } = await db.from('digest_final_documents')
      .select('id,updated_at').eq('edition_id', data.editionId).eq('user_id', userId).maybeSingle();
    if (existingError || !existing) throw new Error('Dokumen final tidak ditemukan. Muat ulang Step 5.');
    if (data.baseUpdatedAt && existing.updated_at !== data.baseUpdatedAt) {
      throw new Error('Dokumen diperbarui dari sesi lain. Muat ulang dokumen sebelum menyimpan perubahan.');
    }
    const safeHtml = sanitizeEditorHtml(data.contentHtml);
    const { data: saved, error: saveError } = await db.from('digest_final_documents').update({
      title: data.title,
      content_html: safeHtml,
      toc_data: data.tocData,
      source_snapshot: source.snapshot,
      source_fingerprint: source.fingerprint,
      updated_at: new Date().toISOString(),
    }).eq('id', existing.id).eq('edition_id', data.editionId).eq('user_id', userId)
      .select('id,edition_id,title,content_html,toc_data,source_fingerprint,updated_at').single();
    if (saveError || !saved) throw new Error('Perubahan dokumen gagal disimpan.');
    return saved;
  });
