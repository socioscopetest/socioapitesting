import { createFileRoute, Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Activity, ShieldAlert, CheckCircle2, XCircle, Database, Globe, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { runLocalTestSuite, runHttpNegativeSuite, runPositiveContractSuite, implementedEndpointRegistry, type LocalTestResult } from '@/features/monitoring/testing';

export const Route = createFileRoute('/api-testing')({
  head: () => ({ meta: [{ title: 'API Testing Center — SocioScope' }, { name: 'description', content: 'Endpoint coverage and positive/negative tests for SocioAPI.' }] }),
  component: ApiTestingPage,
});

function ApiTestingPage() {
  const [results,setResults] = useState<LocalTestResult[]>([]);
  const [ran,setRan] = useState(false);
  const negativeCount = results.filter(item => item.category === 'negative').length;
  const passed = results.filter(item => item.passed).length;
  const grouped = useMemo(() => {
    const groups = new Map<string, typeof implementedEndpointRegistry>();
    for (const endpoint of implementedEndpointRegistry) groups.set(endpoint.category,[...(groups.get(endpoint.category) ?? []),endpoint]);
    return [...groups.entries()];
  },[]);
  function runNegative() { setResults([...runLocalTestSuite(), ...runHttpNegativeSuite()]); setRan(true); }
  function runAllLocal() { setResults([...runPositiveContractSuite(), ...runLocalTestSuite(), ...runHttpNegativeSuite()]); setRan(true); }
  return <main className="min-h-screen bg-background text-foreground">
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Kembali ke Dashboard</Link><h1 className="mt-3 text-3xl font-bold tracking-tight">SocioAPI Testing Center</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Pusat cakupan endpoint, pengujian positif/negatif, validasi data, dan integrasi. Seluruh simulasi lokal tidak mengonsumsi kredit SocioAPI.</p></div>
        <div className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">Inventory saat ini: {implementedEndpointRegistry.length} route terintegrasi</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric icon={<Globe className="h-5 w-5"/>} label="Endpoint terdaftar" value={String(implementedEndpointRegistry.length)} detail="Route yang sudah ada di kode"/>
        <Metric icon={<ShieldAlert className="h-5 w-5"/>} label="Tes negatif lokal" value="21" detail="11 validasi input + 10 simulasi HTTP"/>
        <Metric icon={<Database className="h-5 w-5"/>} label="Kontrak persistensi" value="Disimulasikan" detail="Tes DB live masih tahap integrasi"/>
        <Metric icon={<Activity className="h-5 w-5"/>} label="Katalog dokumentasi" value="Belum lengkap" detail="Route belum dicocokkan satu per satu"/>
      </div>
      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-semibold"><FlaskConical className="h-5 w-5"/>Positive & Negative Testing — tanpa kredit API</h2><p className="mt-1 text-sm text-muted-foreground">Tes lokal mencakup validasi input, simulasi HTTP 400/401/403/404/429/500, JSON rusak, data kosong, billing hilang, dan kegagalan persistensi.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={runNegative}>Jalankan 21 tes negatif</Button><Button onClick={runAllLocal}>Jalankan semua 26 tes lokal</Button></div></div>
        {ran && <div className="mt-4 space-y-3"><div className="flex flex-wrap gap-4 text-sm"><span className="font-medium">{passed}/{results.length} lulus</span><span className="text-emerald-600">{results.filter(r=>r.passed).length} passed</span><span className="text-destructive">{results.filter(r=>!r.passed).length} failed</span></div>{results.map(result=><div key={result.id} className="flex items-start gap-3 rounded-lg border p-3"><span className="mt-0.5">{result.passed?<CheckCircle2 className="h-5 w-5 text-emerald-600"/>:<XCircle className="h-5 w-5 text-destructive"/>}</span><div><p className="text-sm font-medium">{result.label}</p><p className="text-xs text-muted-foreground">{result.detail}</p></div></div>)}</div>}
      </section>
      <section className="space-y-4"><div><h2 className="text-lg font-semibold">Endpoint Coverage Registry</h2><p className="text-sm text-muted-foreground">Daftar berikut merefleksikan route yang saat ini tertanam di aplikasi. Status dokumentasi tetap belum terverifikasi sampai dicocokkan dengan katalog resmi SocioAPI.</p></div>
        {grouped.map(([category,items])=><div key={category} className="overflow-hidden rounded-xl border bg-card"><div className="border-b px-4 py-3 font-semibold capitalize">{category.replaceAll('-',' ')} <span className="ml-2 text-xs font-normal text-muted-foreground">{items.length} route</span></div><div className="divide-y">{items.map(endpoint=><div key={endpoint.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><p className="text-sm font-medium">{endpoint.platform.toUpperCase()} · {endpoint.label}</p><p className="font-mono text-xs text-muted-foreground">{endpoint.path}</p><p className="mt-1 text-xs text-muted-foreground">Wajib: {endpoint.required.join(', ') || 'tidak ada'}</p></div><span className="rounded-full border px-2 py-1 text-xs text-amber-700">Terintegrasi · docs belum diverifikasi</span></div>)}</div></div>)}
      </section>
      <section className="rounded-xl border border-dashed p-5"><h2 className="font-semibold">Tes integrasi API berbayar</h2><p className="mt-1 text-sm text-muted-foreground">Belum dijalankan dari halaman ini. Tes berikutnya perlu memakai kredensial server yang sudah tersimpan, merekam saldo sebelum/sesudah, dan membatasi jumlah request. Negative test HTTP (401/403/404/429) akan menggunakan lingkungan mock atau kontrak sandbox bila tersedia agar tidak membebani kredit maupun mengubah data akun.</p></section>
    </div>
  </main>;
}
function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}) {
 return <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground">{icon}<span className="text-xs">{label}</span></div><p className="mt-3 text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>;
}
