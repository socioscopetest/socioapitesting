import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Activity, FileText, UserRound, Coins, Newspaper, PanelLeftClose, PanelLeftOpen, Settings2, ChevronDown, FlaskConical } from 'lucide-react';
import { getRouteSidebarKey, isSidebarItemActive, PRIMARY_SIDEBAR_ITEMS, DAILY_DIGEST_ITEMS } from '@/lib/sidebar-navigation';
import { Button } from '@/components/ui/button';
import { SidebarPlatformMenu } from '@/components/sidebar-platform-menu';
import { useSidebarSelection, type SidebarSelection } from '@/components/sidebar-selection';
import type { Platform, Action } from '@/features/monitoring/data';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { toast } from 'sonner';

type AppSidebarProps = {
  credits?: number | null; creditTitle?: string; activeKey?: string;
  selection?: SidebarSelection; loading?: boolean; statusLoading?: boolean;
  onChangeMode?: (platform: Platform, action: Action) => void;
  onBroadcast?: () => void; onStatus?: () => void; onHelp?: () => void; onAccount?: () => void;
};

export function AppSidebar({ credits, creditTitle, activeKey, selection, loading = false, statusLoading = false, onChangeMode, onBroadcast, onStatus, onHelp, onAccount }: AppSidebarProps) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const [settingsExpanded, setSettingsExpanded] = useState(true);
  const [digestExpanded, setDigestExpanded] = useState(true);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try { return window.localStorage.getItem('socioscope-sidebar-collapsed') === 'true'; }
    catch { return false; }
  });
  const navigate = useNavigate();
  const remembered = useSidebarSelection();
  const { setSelection, setCredits, setCreditTitle } = remembered;
  const current = selection ?? remembered.selection;
  const selectedKey = activeKey ?? getRouteSidebarKey(pathname);
  const displayedCredits = credits === undefined ? remembered.credits : credits;
  const displayedTitle = creditTitle ?? remembered.creditTitle;

  const { platform: selectedPlatform, action: selectedAction, coreBroadcastMode: selectedBroadcast, statusCheckMode: selectedStatus } = selection ?? remembered.selection;
  const hasSelection = selection !== undefined;
  useEffect(() => {
    if (hasSelection) setSelection({ platform: selectedPlatform, action: selectedAction, coreBroadcastMode: selectedBroadcast, statusCheckMode: selectedStatus });
  }, [hasSelection, selectedPlatform, selectedAction, selectedBroadcast, selectedStatus, setSelection]);
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      const { data: profile, error } = await supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle();
      if (!active) return;
      if (error) { console.warn('Sidebar preference could not be loaded:', error.message); return; }
      const preferences = profile?.preferences && typeof profile.preferences === 'object' && !Array.isArray(profile.preferences)
        ? profile.preferences as Record<string, unknown> : {};
      const saved = preferences['sidebar_collapsed'] === true;
      setCollapsed(saved);
      setSettingsExpanded(preferences['settings_navigation_expanded'] !== false);
      setDigestExpanded(preferences['daily_digest_expanded'] !== false);
      try { window.localStorage.setItem('socioscope-sidebar-collapsed', String(saved)); } catch { /* storage is optional */ }
    }).catch(error => console.warn('Sidebar preference could not be loaded:', error));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('sidebar-collapsed', collapsed);
  }, [collapsed]);

  async function persistNavigationPreference(key: 'settings_navigation_expanded' | 'daily_digest_expanded', value: boolean) {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return;
    const { data: profile, error: readError } = await supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle();
    if (readError) { toast.error('Preferensi menu gagal dibaca.'); return; }
    const preferences = profile?.preferences && typeof profile.preferences === 'object' && !Array.isArray(profile.preferences) ? profile.preferences as Record<string, unknown> : {};
    const { error } = await supabase.from('profiles').update({ preferences: { ...preferences, [key]: value } as Json, updated_at: new Date().toISOString() }).eq('id', userId);
    if (error) toast.error('Preferensi menu gagal disimpan.');
  }

  async function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try { window.localStorage.setItem('socioscope-sidebar-collapsed', String(next)); } catch { /* database remains the source of truth */ }
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return;
    const { data: profile, error: readError } = await supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle();
    if (readError) { setCollapsed(!next); try { window.localStorage.setItem('socioscope-sidebar-collapsed', String(!next)); } catch { /* ignore storage errors */ } toast.error('Preferensi sidebar gagal dibaca dari database.'); console.warn('Sidebar preference could not be read:', readError.message); return; }
    const preferences = profile?.preferences && typeof profile.preferences === 'object' && !Array.isArray(profile.preferences)
      ? profile.preferences as Record<string, unknown> : {};
    const { error } = await supabase.from('profiles').update({
      preferences: { ...preferences, sidebar_collapsed: next } as Json,
      updated_at: new Date().toISOString(),
    }).eq('id', userId);
    if (error) { setCollapsed(!next); try { window.localStorage.setItem('socioscope-sidebar-collapsed', String(!next)); } catch { /* ignore storage errors */ } toast.error('Preferensi sidebar gagal disimpan.'); console.warn('Sidebar preference could not be saved:', error.message); }
  }

  useEffect(() => {
    if (credits !== undefined) setCredits(credits);
    if (creditTitle !== undefined) setCreditTitle(creditTitle);
  }, [credits, creditTitle, setCredits, setCreditTitle]);

  function selectMode(platform: Platform, action: Action) {
    setSelection({ platform, action, coreBroadcastMode: false, statusCheckMode: false });
    if (onChangeMode) onChangeMode(platform, action);
    else void navigate({ to: '/' });
  }
  function selectBroadcast() {
    setSelection({ platform: 'core', action: 'search_post', coreBroadcastMode: true, statusCheckMode: false });
    if (onBroadcast) onBroadcast();
    else void navigate({ to: '/' });
  }
  function selectStatus() {
    setSelection({ ...current, statusCheckMode: true });
    if (onStatus) onStatus();
    else void navigate({ to: '/' });
  }
  function openPanel(panel: 'help' | 'account') {
    const handler = panel === 'help' ? onHelp : onAccount;
    if (handler) handler();
    else { remembered.setPanel(panel); void navigate({ to: '/' }); }
  }

  return <aside className="app-rail" aria-label="Navigasi utama SocioScope">
    <div className="sidebar-brand-row">
      <Link to="/dashboard" className="brand-symbol" aria-label="SocioScope"><Activity size={22} strokeWidth={2.5}/></Link>
      <div className="credit-badge sidebar-credit-badge" title={displayedTitle ?? 'Saldo SocioAPI ditampilkan setelah sinkronisasi billing.'}>
        <Coins size={14}/><strong className="font-mono">{displayedCredits === null ? 'N/A' : displayedCredits.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>
      </div>
    </div>
    <nav className="sidebar-primary-nav" aria-label="Menu utama">
      {PRIMARY_SIDEBAR_ITEMS.map(item => {
        const Icon = item.icon;
        const active = isSidebarItemActive(selectedKey, `route:${item.to}`);
        return <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={`sidebar-nav-item ${active ? 'sidebar-nav-active' : ''}`}>
          <Icon size={16}/><span>{item.label}</span>
        </Link>;
      })}
      <Button type="button" variant="ghost" aria-expanded={digestExpanded} className={`sidebar-nav-item sidebar-nav-group-heading ${DAILY_DIGEST_ITEMS.some(item => isSidebarItemActive(selectedKey, `route:${item.to}`)) ? 'sidebar-nav-active' : ''}`} onClick={() => { const next = !digestExpanded; setDigestExpanded(next); void persistNavigationPreference('daily_digest_expanded', next); }}>
        <Newspaper size={16}/><span>Daily Digest</span><ChevronDown size={14} className={digestExpanded ? '' : '-rotate-90'}/>
      </Button>
      {digestExpanded && <div className="sidebar-nav-submenu">
        {DAILY_DIGEST_ITEMS.map(item => {
          const Icon = item.icon;
          const active = isSidebarItemActive(selectedKey, `route:${item.to}`);
          return <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={`sidebar-nav-item sidebar-nav-subitem ${active ? 'sidebar-nav-active' : ''}`}>
            <Icon size={15}/><span>{item.label}</span>
          </Link>;
        })}
      </div>}
      <Button type="button" variant="ghost" aria-expanded={settingsExpanded} className={`sidebar-nav-item sidebar-nav-group-heading ${['/api-testing','/account','/docs'].some(path => isSidebarItemActive(selectedKey, 'route:' + path)) ? 'sidebar-nav-active' : ''}`} onClick={() => { const next = !settingsExpanded; setSettingsExpanded(next); void persistNavigationPreference('settings_navigation_expanded', next); }}>
        <Settings2 size={16}/><span>Setting</span><ChevronDown size={14} className={settingsExpanded ? '' : '-rotate-90'}/>
      </Button>
      {settingsExpanded && <div className="sidebar-nav-submenu">
        <Link to="/api-testing" aria-current={isSidebarItemActive(selectedKey, 'route:/api-testing') ? 'page' : undefined} className={`sidebar-nav-item sidebar-nav-subitem ${isSidebarItemActive(selectedKey, 'route:/api-testing') ? 'sidebar-nav-active' : ''}`}><FlaskConical size={15}/><span>SocioAPI Testing Lab</span></Link>
        <Link to="/account" aria-current={pathname === '/account' ? 'page' : undefined} className={`sidebar-nav-item sidebar-nav-subitem ${pathname === '/account' ? 'sidebar-nav-active' : ''}`}><UserRound size={15}/><span>Akun SocioScope</span></Link>
        <Link to="/docs" aria-current={isSidebarItemActive(selectedKey, 'route:/docs') ? 'page' : undefined} className={`sidebar-nav-item sidebar-nav-subitem ${isSidebarItemActive(selectedKey, 'route:/docs') ? 'sidebar-nav-active' : ''}`}><FileText size={15}/><span>Dokumentasi SocioAPI</span></Link>
      </div>}
    </nav>
    <SidebarPlatformMenu platform={current.platform} activeSidebarKey={selectedKey} statusCheckMode={current.statusCheckMode} loading={loading} statusLoading={statusLoading} changeMode={selectMode} onBroadcast={selectBroadcast} onStatus={selectStatus}/>
    <div className="sidebar-bottom">
      <Link to="/docs" aria-current={isSidebarItemActive(selectedKey, 'route:/docs') ? 'page' : undefined} className={`sidebar-nav-item ${isSidebarItemActive(selectedKey, 'route:/docs') ? 'sidebar-nav-active' : ''}`}><FileText size={16}/><span>Dokumentasi SocioAPI</span></Link>
      <Button variant="ghost" className="sidebar-nav-item" onClick={() => openPanel('help')}><CircleHelp size={16}/><span>Bantuan</span></Button>
      <Link to="/account" aria-current={pathname === '/account' ? 'page' : undefined} className={`sidebar-nav-item ${pathname === '/account' ? 'sidebar-nav-active' : ''}`}><UserRound size={16}/><span>Akun SocioScope</span></Link>
    </div>
  </aside>;
}
