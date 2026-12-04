import { Link, useRouterState } from '@tanstack/react-router';
import { Activity, Bookmark, Wrench, FlaskConical, BookOpen, Globe2 } from 'lucide-react';

export function AppSidebar() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const items = [
    { to: '/', label: 'Dashboard', icon: Activity },
    { to: '/saved-searches', label: 'Saved searches', icon: Bookmark },
    { to: '/custom-tools', label: 'Custom Tools', icon: Wrench },
    { to: '/api-testing', label: 'SocioAPI Testing Lab', icon: FlaskConical },
  ] as const;
  return <aside className="app-rail" aria-label="Navigasi utama SocioScope">
    <div className="sidebar-brand-row"><Link to="/" className="brand-symbol" aria-label="SocioScope"><Activity size={22} strokeWidth={2.5}/></Link></div>
    <nav className="sidebar-primary-nav" aria-label="Menu utama">
      {items.map(item => { const Icon = item.icon; const active = pathname === item.to; return <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={`sidebar-nav-item ${active ? 'sidebar-nav-active' : ''}`}><Icon size={16}/><span>{item.label}</span></Link>; })}
    </nav>
    <div className="sidebar-platforms">
      <div className="sidebar-section-heading"><Globe2 size={13}/><span>PLATFORM COVERAGE</span></div>
      <div className="sidebar-source-count">9 supported sources</div>
      {['TikTok','Instagram','Facebook','YouTube','Threads','X / Twitter','News','TV Broadcast','Radio Broadcast'].map(label => <div key={label} className="sidebar-platform-item"><span>{label}</span><span className="sidebar-supported">●</span></div>)}
    </div>
    <div className="sidebar-bottom">
      <a href="https://socioapi.com/docs" target="_blank" rel="noreferrer" className="sidebar-nav-item"><BookOpen size={16}/><span>Dokumentasi SocioAPI</span></a>
    </div>
  </aside>;
}
