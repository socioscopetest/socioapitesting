import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { checkApifyConnection } from '@/features/monitoring/search.functions';
import { Activity, CheckCircle2, CircleAlert, Newspaper, ShieldCheck } from 'lucide-react';

export const Route = createFileRoute('/digest-apify')({
  head: () => ({ meta: [
    { title: 'Digest Apify — SocioScope' },
    { name: 'description', content: 'Google News discovery terpisah melalui Apify.' },
  ] }),
  component: DigestApifyPage,
});

function DigestApifyPage() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkApifyConnection>> | null>(null);
  const [error, setError] = useState('');

  async function verifyConnection() {
    if (checking) return;
    setChecking(true);
    setError('');
    try {
      setResult(await checkApifyConnection());
    } catch (cause) {
      setResult(null);
      setError(cause instanceof Error ? cause.message : 'Pemeriksaan koneksi Apify gagal.');
    } finally {
      setChecking(false);
    }
  }

  return <div className="app-shell">
    <AppSidebar />
    <main className="app-main min-w-0 flex-1 space-y-6 p-5 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground"><Newspaper size={16}/> News Intelligence / Apify</div>
          <h1 className="text-2xl font-bold tracking-tight">Digest Apify</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Ruang terpisah untuk pengumpulan dan analisis Google News melalui Apify. Tidak mengubah Daily Digest atau alur pencarian SocioAPI yang sudah berjalan.</p>
        </div>
        <span className="rounded-full border px-3 py-1 text-xs font-medium">QA setup</span>
      </header>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-muted p-2"><ShieldCheck size={20}/></div>
            <div>
              <h2 className="font-semibold">Koneksi Apify</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Memverifikasi token dari server menggunakan endpoint akun Apify. Pemeriksaan ini tidak menjalankan Actor, tidak mengambil artikel, dan tidak menggunakan kredit scraping.</p>
            </div>
          </div>
          <Button onClick={verifyConnection} disabled={checking}>{checking ? 'Memeriksa…' : 'Uji Koneksi Apify'}</Button>
        </div>
        {result && <div className="mt-5 rounded-lg border p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">{result.ok ? <CheckCircle2 className="text-emerald-600" size={18}/> : <CircleAlert className="text-destructive" size={18}/>} {result.ok ? 'Autentikasi Apify berhasil' : 'Autentikasi Apify gagal'}</div>
          <p className="mt-2 text-sm text-muted-foreground">{result.message}</p>
          {result.username && <p className="mt-2 text-sm">Akun: <strong>{result.username}</strong></p>}
          {result.plan && <p className="text-sm">Plan: {result.plan}</p>}
        </div>}
        {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-xl border bg-card p-5"><Activity className="mb-3 text-muted-foreground" size={20}/><h3 className="font-semibold">Actor Runner</h3><p className="mt-2 text-sm text-muted-foreground">Belum diaktifkan. Pengujian Actor hanya dilakukan setelah konfigurasi dan batas biaya disetujui.</p></article>
        <article className="rounded-xl border bg-card p-5"><Newspaper className="mb-3 text-muted-foreground" size={20}/><h3 className="font-semibold">Article Store</h3><p className="mt-2 text-sm text-muted-foreground">Penyimpanan artikel Apify akan dibuat terpisah setelah skema database disiapkan melalui Lovable.</p></article>
        <article className="rounded-xl border bg-card p-5"><ShieldCheck className="mb-3 text-muted-foreground" size={20}/><h3 className="font-semibold">QA / Production</h3><p className="mt-2 text-sm text-muted-foreground">Status validasi dan data QA tidak akan dicampur dengan edisi Digest produksi.</p></article>
      </section>
      <section className="rounded-xl border border-dashed p-5">
        <h2 className="font-semibold">Tahap berikutnya</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Verifikasi autentikasi akun Apify dari backend.</li>
          <li>Konfirmasi skema tabel Apify Digest melalui Lovable (tanpa mengubah tabel Daily Digest).</li>
          <li>Tambahkan editor query dan parameter Indonesia (id-ID), rentang tanggal, serta batas jumlah artikel.</li>
          <li>Jalankan satu uji Actor terbatas setelah batas biaya disetujui.</li>
          <li>Bangun deduplikasi, pengelompokan isu, dan riwayat biaya/run.</li>
        </ol>
      </section>
    </main>
  </div>;
}
