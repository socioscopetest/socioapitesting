import { Link, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { getRouteSidebarKey, isSidebarItemActive } from '@/lib/sidebar-navigation';
import {
  Activity, Bookmark, Wrench, FlaskConical, FileText, Database, Globe2, Music2,
  Instagram, Facebook, Youtube, AtSign, Newspaper, Radio, CircleHelp, UserRound, Coins,
} from 'lucide-react';

const platforms = [
  { label: 'TikTok', icon: Music2 },
  { label: 'Instagram', icon: Instagram },
  { label: 'Facebook', icon: Facebook },
  { label: 'YouTube', icon: Youtube },
  { label: 'Threads', icon: AtSign },
  { label: 'X / Twitter', icon: Activity },
  { label: 'News', icon: Newspaper },
  { label: 'TV Broadcast', icon: Radio },
  { label: 'Radio Broadcast', icon: Radio },
];

export function AppSidebar({ credits = null, creditTitle, children, footerContent, activeKey }: { credits?: number | null; creditTitle?: string; children?: ReactNode; footerContent?: ReactNode; activeKey?: string }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const selectedKey = activeKey ?? getRouteSidebarKey(pathname);
  const items = [
    { to: '/', label: 'Dashboard', icon: Activity },
    { to: '/saved-searches', label: 'Saved searches', icon: Bookmark },
    { to: '/custom-tools', label: 'Custom Tools', icon: Wrench },
    { to: '/api-testing', label: 'SocioAPI Testing Lab', icon: FlaskConical },
    { to: '/daily-digest', label: 'SocioAPI News Discovery', icon: Newspaper },
    { to: '/digest-builder', label: 'Digest Builder', icon: FileText },
    { to: '/digest-data', label: 'Digest Data', icon: Database },
  ] as const;

  return <aside className="app-rail" aria-label="Navigasi utama SocioScope">
    <div className="sidebar-brand-row">
      <Link to="/" className="brand-symbol" aria-label="SocioScope"><Activity size={22} strokeWidth={2.5}/></Link>
      <div className="credit-badge sidebar-credit-badge" title={creditTitle ?? "Saldo SocioAPI ditampilkan setelah sinkronisasi billing."}>
        <Coins size={14}/><strong className="font-mono">{credits === null ? "N/A" : credits.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong>
      </div>
    </div>
    <nav className="sidebar-primary-nav" aria-label="Menu utama">
      {items.map(item => {
        const Icon = item.icon;
        const active = isSidebarItemActive(selectedKey, `route:${item.to}`);
        return <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={`sidebar-nav-item ${active ? 'sidebar-nav-active' : ''}`}>
          <Icon size={16}/><span>{item.label}</span>
        </Link>;
      })}
    </nav>
    {children ?? (<div className="sidebar-platforms">
      <div className="sidebar-section-heading"><Globe2 size={13}/><span>PLATFORM COVERAGE</span></div>
      <div className="sidebar-source-count">9 supported sources</div>
      {platforms.map(({ label, icon: Icon }) => <div key={label} className="sidebar-platform-item">
        <Icon size={16}/><span>{label}</span><span className="sidebar-supported">●</span>
      </div>)}
      <Link to="/tv-station-list" aria-current={pathname === '/tv-station-list' ? 'page' : undefined} className={`sidebar-platform-item pl-8 text-xs ${isSidebarItemActive(selectedKey, 'route:/tv-station-list') ? 'sidebar-nav-active' : ''}`}><Radio size={14}/><span>TV Station List</span></Link>
      <Link to="/radio-station-list" aria-current={pathname === '/radio-station-list' ? 'page' : undefined} className={`sidebar-platform-item pl-8 text-xs ${isSidebarItemActive(selectedKey, 'route:/radio-station-list') ? 'sidebar-nav-active' : ''}`}>
        <Radio size={14}/><span>Radio Station List</span>
      </Link>
    </div>) }
    {footerContent ?? (<div className="sidebar-bottom">
      <Link to="/docs" aria-current={pathname === '/docs' ? 'page' : undefined} className={`sidebar-nav-item ${isSidebarItemActive(selectedKey, 'route:/docs') ? 'sidebar-nav-active' : ''}`}><FileText size={16}/><span>Dokumentasi SocioAPI</span></Link>
      <Link to="/" className="sidebar-nav-item"><CircleHelp size={16}/><span>Bantuan</span></Link>
      <Link to="/" className="sidebar-nav-item"><UserRound size={16}/><span>Akun workspace</span></Link>
    </div>) }
  </aside>;
}
