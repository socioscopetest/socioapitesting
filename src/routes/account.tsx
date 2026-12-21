import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Activity, KeyRound, Loader2, LockKeyhole, LogOut, Mail, Monitor, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';

export const Route = createFileRoute('/account')({
  head: () => ({ meta: [
    { title: 'Akun SocioScope — Pengaturan Profil' },
    { name: 'description', content: 'Kelola informasi profil, keamanan password, dan sesi akun SocioScope.' },
  ] }),
  component: AccountPage,
});

type Profile = { full_name: string | null; email: string | null; avatar_url: string | null };

function browserLabel(userAgent: string) {
  if (/Edg\//.test(userAgent)) return 'Microsoft Edge';
  if (/Chrome\//.test(userAgent) && !/Edg\//.test(userAgent)) return 'Google Chrome';
  if (/Firefox\//.test(userAgent)) return 'Mozilla Firefox';
  if (/Safari\//.test(userAgent) && !/Chrome\//.test(userAgent)) return 'Safari';
  return 'Browser saat ini';
}

function AccountPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [endingSessions, setEndingSessions] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState<Profile>({ full_name: '', email: '', avatar_url: null });
  const [originalName, setOriginalName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [lastSignIn, setLastSignIn] = useState<string | null>(null);
  const [browser, setBrowser] = useState('Browser saat ini');
  const [sessionExpiry, setSessionExpiry] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      setLoading(true);
      try {
        const [{ data: authData, error: authError }, { data: sessionData }] = await Promise.all([
          supabase.auth.getUser(),
          supabase.auth.getSession(),
        ]);
        if (authError) throw authError;
        const user = authData.user;
        if (!user) {
          if (active) setUserId(null);
          return;
        }
        const { data, error } = await supabase.from('profiles')
          .select('full_name, email, avatar_url')
          .eq('id', user.id)
          .maybeSingle();
        if (error) throw error;
        if (!active) return;
        const name = data?.full_name ?? String(user.user_metadata?.['full_name'] ?? user.user_metadata?.['name'] ?? '');
        setUserId(user.id);
        setEmail(user.email ?? '');
        setProfile({ full_name: name, email: user.email ?? data?.email ?? '', avatar_url: data?.avatar_url ?? null });
        setOriginalName(name);
        setLastSignIn(user.last_sign_in_at ?? null);
        setSessionExpiry(sessionData.session?.expires_at ?? null);
        setBrowser(typeof navigator === 'undefined' ? 'Browser saat ini' : browserLabel(navigator.userAgent));
      } catch (error) {
        console.error('Unable to load SocioScope account:', error);
        toast.error('Informasi akun belum dapat dimuat.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAccount();
    return () => { active = false; };
  }, []);

  const hasProfileChanges = profile.full_name.trim() !== originalName;
  const sessionExpiryLabel = useMemo(() => sessionExpiry ? new Date(sessionExpiry * 1000).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Diperbarui otomatis oleh Supabase Auth', [sessionExpiry]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setSavingProfile(true);
    try {
      const fullName = profile.full_name.trim();
      const { error } = await supabase.from('profiles').update({ full_name: fullName }).eq('id', userId);
      if (error) throw error;
      const { error: metadataError } = await supabase.auth.updateUser({ data: { full_name: fullName } });
      if (metadataError) throw metadataError;
      setOriginalName(fullName);
      toast.success('Informasi profil berhasil diperbarui.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Profil gagal disimpan.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email) return;
    if (newPassword.length < 8) { toast.error('Password baru minimal 8 karakter.'); return; }
    if (newPassword !== confirmPassword) { toast.error('Konfirmasi password tidak sama.'); return; }
    setSavingPassword(true);
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (verifyError) throw new Error('Password saat ini tidak sesuai.');
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password akun berhasil diubah.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Password gagal diubah.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function endOtherSessions() {
    setEndingSessions(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw error;
      toast.success('Sesi pada perangkat lain telah diminta untuk diakhiri. Sesi ini tetap aktif.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Sesi lain gagal diakhiri.');
    } finally {
      setEndingSessions(false);
    }
  }

  async function signOutCurrent() {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) { toast.error('Tidak dapat keluar dari sesi ini.'); return; }
    await navigate({ to: '/' });
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary" /></div>;
  if (!userId) return <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center"><UserRound size={30} className="text-primary" /><h1 className="text-xl font-bold">Masuk ke SocioScope</h1><p className="max-w-sm text-sm text-muted-foreground">Silakan masuk untuk mengelola profil, password, dan sesi akun Anda.</p><Button asChild><Link to="/">Kembali ke dashboard untuk masuk</Link></Button></div>;

  return <div className="min-h-screen">
    <AppSidebar />
    <div className="app-main">
      <header className="topbar"><div className="flex items-center gap-2 text-[11px]"><span className="text-muted-foreground">Workspace</span><span className="text-border">/</span><span className="font-semibold">Akun SocioScope</span></div><Link to="/" className="text-xs text-muted-foreground hover:text-foreground">Dashboard →</Link></header>
      <main className="dashboard mx-auto w-full max-w-5xl px-5 py-9 md:px-8">
        <div className="mb-8"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Pengaturan</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Akun SocioScope</h1><p className="mt-2 text-sm text-muted-foreground">Kelola profil dan sesi akun Anda.</p></div>

        <section id="informasi-profil" className="mb-6 rounded-xl border border-border bg-card">
          <div className="flex items-start gap-3 border-b border-border px-5 py-4"><div className="rounded-lg bg-primary/10 p-2 text-primary"><UserRound size={18}/></div><div><h2 className="font-semibold">1. Informasi Profil</h2><p className="mt-1 text-xs text-muted-foreground">Informasi dasar yang digunakan pada akun SocioScope.</p></div></div>
          <form onSubmit={saveProfile} className="grid gap-4 p-5 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Nama lengkap<Input value={profile.full_name ?? ''} onChange={event => setProfile(value => ({ ...value, full_name: event.target.value }))} placeholder="Nama lengkap" maxLength={100} /></label>
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Email akun<div className="relative"><Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" value={email} readOnly disabled /></div><span className="text-[11px] font-normal">Email dikelola melalui autentikasi akun.</span></label>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" disabled={!hasProfileChanges || savingProfile}>{savingProfile ? <Loader2 className="animate-spin"/> : null}Simpan profil</Button></div>
          </form>
        </section>

        <section id="keamanan-akun" className="mb-6 rounded-xl border border-border bg-card">
          <div className="flex items-start gap-3 border-b border-border px-5 py-4"><div className="rounded-lg bg-primary/10 p-2 text-primary"><ShieldCheck size={18}/></div><div><h2 className="font-semibold">2. Keamanan Akun</h2><p className="mt-1 text-xs text-muted-foreground">Perbarui password untuk menjaga keamanan akun Anda.</p></div></div>
          <form onSubmit={changePassword} className="grid gap-4 p-5 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground sm:col-span-2">Password saat ini<Input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></label>
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Password baru<Input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => setNewPassword(event.target.value)} required /><span className="text-[11px] font-normal">Minimal 8 karakter.</span></label>
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Konfirmasi password baru<Input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></label>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}>{savingPassword ? <Loader2 className="animate-spin"/> : <KeyRound size={15}/>}Ubah password</Button></div>
          </form>
        </section>

        <section id="sesi-akun" className="rounded-xl border border-border bg-card">
          <div className="flex items-start gap-3 border-b border-border px-5 py-4"><div className="rounded-lg bg-primary/10 p-2 text-primary"><Monitor size={18}/></div><div><h2 className="font-semibold">3. Sesi Akun</h2><p className="mt-1 text-xs text-muted-foreground">Pantau sesi saat ini dan akhiri akses dari perangkat lain.</p></div></div>
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3"><Monitor size={18} className="mt-0.5 text-primary"/><div><p className="text-sm font-semibold">{browser} · Sesi ini</p><p className="mt-1 text-xs text-muted-foreground">{email}</p><p className="mt-2 text-[11px] text-muted-foreground">Login terakhir: {lastSignIn ? new Date(lastSignIn).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Informasi tidak tersedia'}</p><p className="mt-1 text-[11px] text-muted-foreground">Masa berlaku token: {sessionExpiryLabel}</p></div></div>
              <span className="rounded-full bg-success-soft px-2.5 py-1 text-[10px] font-semibold text-primary">Aktif</span>
            </div>
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold">Akhiri sesi di perangkat lain</p><p className="mt-1 max-w-xl text-xs text-muted-foreground">Semua sesi selain sesi ini akan dicabut. Perangkat lain mungkin masih memiliki access token yang berlaku hingga kedaluwarsa.</p></div><Button variant="outline" onClick={() => void endOtherSessions()} disabled={endingSessions}>{endingSessions ? <Loader2 className="animate-spin"/> : <RefreshCw size={15}/>}Akhiri sesi lain</Button></div>
            <div className="flex justify-end border-t border-border pt-4"><Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => void signOutCurrent()}><LogOut size={15}/>Keluar dari sesi ini</Button></div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">Catatan: Supabase Auth menyediakan tindakan pencabutan sesi lain, tetapi API client tidak menyediakan daftar lengkap perangkat/sesi aktif. Halaman ini hanya menampilkan sesi yang sedang digunakan dan tidak membuat daftar perangkat palsu.</p>
          </div>
        </section>
      </main>
    </div>
  </div>;
}
