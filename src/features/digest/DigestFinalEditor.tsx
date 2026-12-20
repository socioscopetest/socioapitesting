import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bold, Check, ChevronDown, ChevronRight, Heading1, Heading2, Italic, Link2, List, Loader2, Printer, RefreshCw, Underline } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getDigestFinalDocument, saveDigestFinalDocument } from '@/features/digest/digest-final-document.functions';

type TocTopic = { id: string; label: string };
type TocCategory = { id: string; label: string; topics: TocTopic[] };
type TocData = { items: TocCategory[] };
type FinalDocument = {
  id: string;
  edition_id: string;
  title: string;
  content_html: string;
  toc_data: TocData;
  source_fingerprint: string;
  updated_at: string;
};

export function DigestFinalEditor({ editionId }: { editionId: string }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editRevision = useRef(0);
  const [documentRow, setDocumentRow] = useState<FinalDocument | null>(null);
  const [title, setTitle] = useState('Daily Executive Digest');
  const [contentHtml, setContentHtml] = useState('');
  const [tocData, setTocData] = useState<TocData>({ items: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [sourceChanged, setSourceChanged] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getDigestFinalDocument({ data: { editionId } });
      const row = result.document as FinalDocument;
      setDocumentRow(row);
      setTitle(row.title);
      setContentHtml(row.content_html);
      setTocData(row.toc_data || { items: [] });
      setSourceChanged(result.sourceChanged);
      setDirty(false);
      setExpanded((row.toc_data?.items || []).map(item => item.id));
      if (editorRef.current) editorRef.current.innerHTML = row.content_html;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Dokumen final gagal dimuat.');
    } finally {
      setLoading(false);
    }
  }, [editionId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (documentRow && !loading && editorRef.current) editorRef.current.innerHTML = contentHtml;
  }, [documentRow?.id, documentRow?.content_html, loading]);

  const save = useCallback(async () => {
    if (!documentRow || !dirty || sourceChanged) return;
    setSaving(true);
    setError('');
    const savingRevision = editRevision.current;
    const contentToSave = editorRef.current?.innerHTML ?? contentHtml;
    try {
      const saved = await saveDigestFinalDocument({ data: {
        editionId,
        title,
        contentHtml: contentToSave,
        tocData,
        sourceFingerprint: documentRow.source_fingerprint,
        baseUpdatedAt: documentRow.updated_at,
      } }) as FinalDocument;
      setDocumentRow(current => current ? { ...current, ...saved } : current);
      setDirty(editRevision.current !== savingRevision);
      setNotice('Semua perubahan tersimpan.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan dokumen.');
    } finally {
      setSaving(false);
    }
  }, [contentHtml, dirty, documentRow, editionId, sourceChanged, title, tocData]);

  useEffect(() => {
    if (!dirty || loading || sourceChanged) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void save(); }, 1500);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [dirty, contentHtml, title, tocData, loading, sourceChanged, save]);

  function markDirty() { editRevision.current += 1; setDirty(true); }

  function updateTocLabel(categoryId: string, topicId: string | null, label: string) {
    const next = { items: tocData.items.map(category => category.id !== categoryId ? category : {
      ...category,
      label: topicId ? category.label : label,
      topics: topicId ? category.topics.map(topic => topic.id === topicId ? { ...topic, label } : topic) : category.topics,
    }) };
    const nodeId = topicId ? `topic-${topicId}` : `category-${categoryId}`;
    const editor = editorRef.current;
    if (editor) {
      const target = editor.querySelector<HTMLElement>(`#${nodeId}`);
      if (target) target.textContent = label;
      setContentHtml(editor.innerHTML);
    }
    setTocData(next);
    markDirty();
  }

  function format(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setContentHtml(editorRef.current.innerHTML);
      markDirty();
    }
  }

  function jumpTo(id: string) {
    const target = editorRef.current?.querySelector<HTMLElement>(`#${id}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function copyDocument() {
    const text = editorRef.current?.innerText || '';
    await navigator.clipboard.writeText(text);
    setNotice('Isi dokumen disalin ke clipboard.');
  }

  const statusLabel = saving ? 'Menyimpan…' : dirty ? 'Perubahan belum tersimpan' : 'Tersimpan';
  const categories = useMemo(() => tocData.items, [tocData]);

  if (loading) return <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Memuat dokumen final…</div>;
  if (error && !documentRow) return <div role="alert" className="rounded-xl border border-destructive/40 p-5 text-sm text-destructive">{error}<Button className="ml-3" size="sm" variant="outline" onClick={() => void load()}>Coba lagi</Button></div>;

  return <section className="digest-final-print-root space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">FINAL DIGEST EDITOR</p>
        <div className="mt-1 flex items-center gap-2 text-sm">
          {saving ? <Loader2 className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4 text-emerald-600"/>}
          <span>{statusLabel}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void copyDocument()}>Copy</Button>
        <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4"/>PDF / Print</Button>
        <Button size="sm" variant="outline" onClick={() => void save()} disabled={!dirty || saving || sourceChanged}>Simpan sekarang</Button>
      </div>
    </div>

    {sourceChanged && <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"/>
      <div className="flex-1"><strong>Sumber Step 4 berubah.</strong><p className="mt-1 text-muted-foreground">Dokumen final tidak diperbarui otomatis agar hasil suntingan Anda tetap aman. Muat ulang untuk memeriksa versi sumber terbaru; pembaruan isi perlu dilakukan secara sadar.</p></div>
      <Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4"/>Muat ulang</Button>
    </div>}

    {error && <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
    {notice && <div role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{notice}</div>}

    <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="digest-final-sidebar h-fit rounded-xl border bg-card p-4 xl:sticky xl:top-4">
        <h3 className="mb-3 text-sm font-semibold">Navigasi & Daftar Isi</h3>
        <div className="space-y-3">
          {categories.map(category => <div key={category.id}>
            <div className="flex items-center gap-1">
              <button className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => setExpanded(current => current.includes(category.id) ? current.filter(id => id !== category.id) : [...current, category.id])} aria-label="Buka/tutup kategori">
                {expanded.includes(category.id) ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}
              </button>
              <input aria-label="Nama kategori pada daftar isi" className="min-w-0 flex-1 rounded px-1 py-1 text-sm font-semibold hover:bg-muted focus:bg-muted focus:outline-none" value={category.label} disabled={sourceChanged} onChange={event => updateTocLabel(category.id, null, event.target.value)}/>
              <button className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => jumpTo(`category-${category.id}`)} aria-label="Menuju kategori"><ChevronRight className="h-4 w-4"/></button>
            </div>
            {expanded.includes(category.id) && <div className="ml-7 mt-1 space-y-1 border-l pl-2">
              {category.topics.map(topic => <div key={topic.id} className="flex items-center gap-1">
                <input aria-label="Nama topik pada daftar isi" className="min-w-0 flex-1 rounded px-1 py-1 text-xs hover:bg-muted focus:bg-muted focus:outline-none" value={topic.label} disabled={sourceChanged} onChange={event => updateTocLabel(category.id, topic.id, event.target.value)}/>
                <button className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => jumpTo(`topic-${topic.id}`)} aria-label="Menuju topik"><ChevronRight className="h-3 w-3"/></button>
              </div>)}
            </div>}
          </div>)}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Nama di daftar isi dapat diedit. ID kategori dan topik sumber tetap dipertahankan.</p>
      </aside>

      <div className="min-w-0 rounded-xl border bg-card">
        <div className="digest-final-toolbar sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b bg-card/95 p-2 backdrop-blur">
          <Button size="icon" variant="ghost" aria-label="Bold" onClick={() => format('bold')}><Bold className="h-4 w-4"/></Button>
          <Button size="icon" variant="ghost" aria-label="Italic" onClick={() => format('italic')}><Italic className="h-4 w-4"/></Button>
          <Button size="icon" variant="ghost" aria-label="Underline" onClick={() => format('underline')}><Underline className="h-4 w-4"/></Button>
          <span className="mx-1 h-6 w-px bg-border"/>
          <Button size="icon" variant="ghost" aria-label="Heading 1" onClick={() => format('formatBlock', 'H1')}><Heading1 className="h-4 w-4"/></Button>
          <Button size="icon" variant="ghost" aria-label="Heading 2" onClick={() => format('formatBlock', 'H2')}><Heading2 className="h-4 w-4"/></Button>
          <Button size="icon" variant="ghost" aria-label="Insert link" onClick={() => { const url = window.prompt('Masukkan URL HTTPS'); if (url && /^https:\/\//i.test(url)) format('createLink', url); }}><Link2 className="h-4 w-4"/></Button>
          <Button size="icon" variant="ghost" aria-label="Bullet list" onClick={() => format('insertUnorderedList')}><List className="h-4 w-4"/></Button>
        </div>
        <input value={title} disabled={sourceChanged} onChange={event => { const nextTitle = event.target.value; setTitle(nextTitle); const heading = editorRef.current?.querySelector<HTMLElement>('#digest-title'); if (heading) heading.textContent = nextTitle; if (editorRef.current) setContentHtml(editorRef.current.innerHTML); markDirty(); }} aria-label="Judul dokumen" className="digest-final-title mx-8 mt-6 w-[calc(100%-4rem)] border-b bg-transparent pb-3 text-2xl font-bold tracking-tight focus:outline-none"/>
        <div
          ref={editorRef}
          contentEditable={!sourceChanged}
          suppressContentEditableWarning
          onPaste={event => { event.preventDefault(); const text = event.clipboardData.getData('text/plain'); document.execCommand('insertText', false, text); }}
          onInput={event => { setContentHtml(event.currentTarget.innerHTML); markDirty(); }}
          className="digest-final-print-content digest-final-content min-h-[70vh] px-8 py-6 text-sm leading-7 outline-none"
          aria-label="Isi dokumen Digest yang dapat diedit"
        />
      </div>
    </div>
  </section>;
}
