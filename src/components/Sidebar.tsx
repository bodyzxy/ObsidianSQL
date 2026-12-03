import {
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FilePlus2,
  KeyRound,
  ListTree,
  Table2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ColumnSchema, ConnectionConfig, IndexInfo, TableInfo } from '../types';

interface SidebarProps {
  connections: ConnectionConfig[];
  activeConnId: string;
  onSelectConn: (id: string) => void;
  tables: TableInfo[];
  selectedTable: string;
  onOpenTableData: (table: string) => void;
  onNewScript: (table?: string) => void;
  onDesignTable: (table: string) => void;
  onImportTable: (table: string) => void;
  onExportTable: (table: string) => void;
  tableColumnsMap: Record<string, ColumnSchema[]>;
  tableIndexesMap: Record<string, IndexInfo[]>;
  onInsertIdentifier: (text: string) => void;
}

export function Sidebar({
  connections,
  activeConnId,
  onSelectConn,
  tables,
  selectedTable,
  onOpenTableData,
  onNewScript,
  onDesignTable,
  onImportTable,
  onExportTable,
  tableColumnsMap,
  tableIndexesMap,
  onInsertIdentifier,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; table: string } | null>(null);

  useEffect(() => {
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const toggleExpand = (name: string) => {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <aside className="glass-obsidian rounded-2xl w-64 shrink-0 flex flex-col overflow-hidden relative">
      <div className="p-3.5 border-b border-white/10">
        <div className="text-[11px] uppercase tracking-wider text-[#FAF8F5]/45 font-semibold mb-2">
          Connections
        </div>
        <div className="space-y-1">
          {connections.map((conn) => {
            const active = conn.id === activeConnId;
            return (
              <button
                key={conn.id}
                onClick={() => onSelectConn(conn.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                  active
                    ? 'bg-white/10 text-[#FAF8F5] border border-white/15'
                    : 'text-[#FAF8F5]/70 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span className="truncate font-medium">{conn.name}</span>
                </div>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    active ? 'bg-[#F97316] shadow-[0_0_8px_#F97316]' : 'bg-white/20'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3.5 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] uppercase tracking-wider text-[#FAF8F5]/45 font-semibold">
            Tables ({tables.length})
          </span>
          <button
            onClick={() => onNewScript()}
            className="glass-pill px-2 py-0.5 rounded-full text-[10px] text-[#F97316] flex items-center gap-1 cursor-pointer"
          >
            <FilePlus2 className="w-3 h-3" />
            <span>新建脚本</span>
          </button>
        </div>

        <div className="space-y-1">
          {tables.map((t) => {
            const isOpen = Boolean(expanded[t.name]);
            const cols = tableColumnsMap[t.name] ?? [];
            const idxs = tableIndexesMap[t.name] ?? [];
            const isSelected = selectedTable === t.name;
            return (
              <div key={t.name}>
                <div
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxMenu({ x: e.clientX, y: e.clientY, table: t.name });
                  }}
                  className={`w-full flex items-center gap-1 px-1.5 py-1.5 rounded-lg text-xs transition-colors ${
                    isSelected ? 'bg-[#EA580C]/20 text-[#FAF8F5]' : 'text-[#FAF8F5]/80 hover:bg-white/5'
                  }`}
                >
                  <button
                    onClick={() => toggleExpand(t.name)}
                    className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                    title="展开字段与索引"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[#F97316]" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[#FAF8F5]/40" />
                    )}
                  </button>
                  <button
                    onClick={() => onOpenTableData(t.name)}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    title="点击查看表数据 · 右键更多操作"
                  >
                    <Table2 className="w-3.5 h-3.5 text-[#FAF8F5]/55 shrink-0" />
                    <span className="truncate font-medium">{t.name}</span>
                  </button>
                </div>

                {isOpen && cols.length > 0 && (
                  <div className="ml-4 pl-2 border-l border-white/10 mt-1 space-y-0.5">
                    {cols.map((col) => (
                      <div
                        key={col.name}
                        onDoubleClick={() => onInsertIdentifier(col.name)}
                        title="双击插入字段名"
                        className="flex items-center justify-between gap-1 px-2 py-1 rounded-md text-[11px] text-[#FAF8F5]/70 hover:bg-white/5 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {col.isPrimaryKey && <KeyRound className="w-3 h-3 text-[#F97316] shrink-0" />}
                          <span className="truncate font-mono">{col.name}</span>
                        </div>
                        <span className="text-[10px] text-[#FAF8F5]/40 shrink-0">{col.type}</span>
                      </div>
                    ))}
                    {idxs.length > 0 && (
                      <div className="pt-1 mt-1 border-t border-white/5 space-y-0.5">
                        {idxs.map((idx) => (
                          <div
                            key={idx.name}
                            className="flex items-center justify-between gap-1 px-2 py-0.5 text-[10px] text-[#FAF8F5]/55 font-mono"
                          >
                            <span className="flex items-center gap-1 truncate">
                              <ListTree className="w-2.5 h-2.5 text-[#F97316] shrink-0" />
                              {idx.name}
                            </span>
                            <span className="text-[9px] text-[#F97316]/80 shrink-0">
                              {idx.primary ? 'PK' : idx.unique ? 'UQ' : 'IDX'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-50 glass-obsidian rounded-xl p-1.5 w-48 shadow-2xl border border-white/15 text-xs space-y-0.5"
        >
          <button
            onClick={() => onOpenTableData(ctxMenu.table)}
            className="w-full px-3 py-1.5 rounded-lg hover:bg-white/10 text-left flex items-center gap-2 cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5 text-[#F97316]" />
            <span>查看表数据</span>
          </button>
          <button
            onClick={() => onNewScript(ctxMenu.table)}
            className="w-full px-3 py-1.5 rounded-lg hover:bg-white/10 text-left flex items-center gap-2 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-[#F97316]" />
            <span>新建 SQL 脚本</span>
          </button>
          <button
            onClick={() => onDesignTable(ctxMenu.table)}
            className="w-full px-3 py-1.5 rounded-lg hover:bg-white/10 text-left flex items-center gap-2 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-[#F97316]" />
            <span>设计表结构 / 索引</span>
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            onClick={() => onImportTable(ctxMenu.table)}
            className="w-full px-3 py-1.5 rounded-lg hover:bg-white/10 text-left flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>导入数据 (CSV/JSON/SQL)</span>
          </button>
          <button
            onClick={() => onExportTable(ctxMenu.table)}
            className="w-full px-3 py-1.5 rounded-lg hover:bg-white/10 text-left flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>导出表数据 (CSV)</span>
          </button>
        </div>
      )}
    </aside>
  );
}
