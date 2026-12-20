import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Action, Platform } from '@/features/monitoring/data';

export type SidebarSelection = { platform: Platform; action: Action; coreBroadcastMode: boolean; statusCheckMode: boolean };
const initialSelection: SidebarSelection = { platform: 'tiktok', action: 'search_post', coreBroadcastMode: false, statusCheckMode: false };
type SidebarContextValue = {
  selection: SidebarSelection; setSelection: (selection: SidebarSelection) => void;
  credits: number | null; setCredits: (credits: number | null) => void;
  creditTitle: string | undefined; setCreditTitle: (title: string | undefined) => void;
  panel: 'help' | 'account' | null; setPanel: (panel: 'help' | 'account' | null) => void;
};
const SidebarContext = createContext<SidebarContextValue | null>(null);

export function SidebarSelectionProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState(initialSelection);
  const [credits, setCredits] = useState<number | null>(null);
  const [creditTitle, setCreditTitle] = useState<string>();
  const [panel, setPanel] = useState<'help' | 'account' | null>(null);
  return <SidebarContext.Provider value={{ selection, setSelection, credits, setCredits, creditTitle, setCreditTitle, panel, setPanel }}>{children}</SidebarContext.Provider>;
}

export function useSidebarSelection() {
  const context = useContext(SidebarContext);
  if (!context) throw new Error('SidebarSelectionProvider is required');
  return context;
}
