import { motion } from 'framer-motion';
import { Database, Play, ScrollText, Table2, Terminal, Unplug } from 'lucide-react';
import type { ConnectionConfig, ViewTab } from '../types';

interface TopBarProps {
  activeTab: ViewTab;
  onTabChange: (tab: ViewTab) => void;
  activeConn?: ConnectionConfig;
  onRunSql: () => void;
  isRunning: boolean;
  hasSelection?: boolean;
}

const TABS: { id: ViewTab; label: string; icon: typeof Terminal }[] = [
  { id: 'workspace', label: 'Workspace', icon: Terminal },
  { id: 'schema', label: 'Schema', icon: Table2 },
  { id: 'audit', label: 'Audit Log', icon: ScrollText },
  { id: 'connections', label: 'Connections', icon: Unplug },
];

export function TopBar({ activeTab, onTabChange, activeConn, onRunSql, isRunning, hasSelection }: TopBarProps) {
  const isElectron = typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron');

  return (
    <header
      className={`glass-obsidian rounded-2xl px-4 py-2.5 flex items-center justify-between gap-4 [-webkit-app-region:drag] ${
        isElectron ? 'pl-20' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {!isElectron && (
          <div className="flex items-center gap-1.5 mr-1">
            <span className="w-3 h-3 rounded-full bg-[#FF5F56] inline-block" />
            <span className="w-3 h-3 rounded-full bg-[#FFBD2E] inline-block" />
            <span className="w-3 h-3 rounded-full bg-[#27C93F] inline-block" />
          </div>
        )}
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F97316] to-[#C2410C] flex items-center justify-center shadow-lg shadow-[#EA580C]/30 shrink-0">
          <Database className="w-4 h-4 text-[#FAF8F5]" />
        </div>
        <div className="hidden sm:block truncate">
          <div className="text-sm font-semibold tracking-tight text-[#FAF8F5]">ObsidianSQL</div>
          <div className="text-[11px] text-[#FAF8F5]/50 truncate">
            {activeConn ? `${activeConn.name} · ${activeConn.engine.toUpperCase()}` : '未选择连接'}
          </div>
        </div>
      </div>

      <nav className="glass-pill rounded-full p-1 flex items-center gap-1 [-webkit-app-region:no-drag]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                active ? 'text-[#141416]' : 'text-[#FAF8F5]/70 hover:text-[#FAF8F5]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="active-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[#FAF8F5] shadow-md"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <button
        onClick={onRunSql}
        disabled={isRunning || !activeConn}
        className="glass-btn-orange px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 [-webkit-app-region:no-drag]"
      >
        <Play className="w-3.5 h-3.5 fill-current" />
        <span>{isRunning ? 'Running...' : hasSelection ? '运行选中' : 'Run SQL'}</span>
      </button>
    </header>
  );
}
