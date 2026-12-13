import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { AppSidebar } from '@/components/app-sidebar';
import sections from '@/features/docs/sections.json';

type DocSection = { id: string; group: string; title: string; html: string; source?: string };
const allSections = sections as DocSection[];

export const Route = createFileRoute('/docs')({
  head: () => ({ meta: [
    { title: 'Dokumentasi SocioAPI — SocioScope' },
    { name: 'description', content: 'Buku panduan dan referensi API SocioAPI di dalam SocioScope.' },
    { property: 'og:title', content: 'Dokumentasi SocioAPI — SocioScope' },
    { property: 'og:description', content: 'Buku panduan dan referensi API SocioAPI di dalam SocioScope.' },
  ] }),
  component: DocsPage,
});

function DocsPage() {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(allSections[0]?.id ?? '');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allSections;
    return allSections.filter(s => s.title.toLowerCase().includes(q) || s.html.replace(/<[^>]+>/g, ' ').toLowerCase().includes(q));
  }, [query]);
  const active = allSections.find(s => s.id === activeId) ?? allSections[0];
  const groups = [...new Set(filtered.map(s => s.group))];

  return <main className="min-h-screen bg-background text-foreground">
    <div className="min-h-screen lg:flex">
      <AppSidebar />
      <div className="app-main min-w-0 flex-1">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-8">
          <aside className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Dokumentasi SocioAPI</h1>
              <p className="mt-1 text-xs text-muted-foreground">{allSections.length} bab dari Buku Panduan dan referensi resmi.</p>
            </div>
            <label className="flex h-10 items-center gap-2 rounded-md border bg-background px-3 text-sm">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input aria-label="Cari dokumentasi" className="min-w-0 flex-1 bg-transparent outline-hidden" placeholder="Cari endpoint, field, error…" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            {groups.map(group => <nav key={group} aria-label={group} className="space-y-1">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
              {filtered.filter(s => s.group === group).map(s => <button key={s.id} type="button" onClick={() => { setActiveId(s.id); window.scrollTo({ top: 0 }); }} className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${s.id === active?.id ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}>{s.title}</button>)}
            </nav>)}
            {filtered.length === 0 && <p className="px-2 text-sm text-muted-foreground">Tidak ada bab yang cocok.</p>}
          </aside>
          {active && <article className="min-w-0 rounded-xl border bg-card p-5 sm:p-8">
            <p className="text-xs text-muted-foreground">{active.group}</p>
            <h2 className="mt-1 text-2xl font-bold">{active.title}</h2>
            {active.source && <a href={active.source} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline">Sumber asli <ExternalLink className="h-3 w-3" /></a>}
            <div className="doc-prose mt-6" dangerouslySetInnerHTML={{ __html: active.html }} />
          </article>}
        </div>
      </div>
    </div>
  </main>;
}
