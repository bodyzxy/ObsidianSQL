import { sql as sqlLang } from '@codemirror/lang-sql';
import CodeMirror from '@uiw/react-codemirror';
import {
  Download,
  Eye,
  FileCode2,
  Maximize2,
  Minimize2,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../api';
import type { AuditLogEntry, ColumnSchema, IndexInfo, QueryResult } from '../types';
import { exportAsCsv, exportAsJson, exportAsSql } from '../utils/exportData';
import { QuickSchemaDrawer } from './QuickSchemaDrawer';

export interface WorkspaceTabItem {
  id: string;
  kind: 'table' | 'script';
  title: string;
  tableName?: string;
  sql: string;
  selectedSql?: string;
  whereClause?: string;
  page?: number;
  result: QueryResult | null;
  error: string | null;
}

interface WorkspaceViewProps {
  connId: string;
  tabs: WorkspaceTabItem[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewScript: () => void;
  onUpdateTab: (id: string, patch: Partial<WorkspaceTabItem>) => void;
  onRunTab: (tab: WorkspaceTabItem) => void;
  onOpenImport: (table: string) => void;
  columns: ColumnSchema[];
  indexes: IndexInfo[];
  tableColumnsMap: Record<string, ColumnSchema[]>;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onSchemaApplied: () => void;
  recentLogs: AuditLogEntry[];
  retentionDays: number;
  onOpenAuditTab: () => void;
  onInspectLog: (log: AuditLogEntry) => void;
}

function formatSqlQuick(input: string): string {
  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'INNER JOIN',
    'ORDER BY', 'GROUP BY', 'LIMIT', 'UPDATE', 'SET', 'INSERT INTO', 'VALUES', 'DELETE FROM',
  ];
  let out = input.trim();
  for (const kw of keywords) {
    out = out.replace(new RegExp(`\\b${kw}\\b`, 'gi'), `\n${kw}`);
  }
  return out.replace(/^\n+/, '').replace(/\n{2,}/g, '\n');
}

export function WorkspaceView({
  connId,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewScript,
  onUpdateTab,
  onRunTab,
  onOpenImport,
  columns,
  indexes,
  tableColumnsMap,
  drawerOpen,
  onToggleDrawer,
  onSchemaApplied,
  recentLogs,
  retentionDays,
  onOpenAuditTab,
  onInspectLog,
}: WorkspaceViewProps) {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [editingCell, setEditingCell] = useState<{ rowIdx: number; col: string; val: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const schemaCompletion = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const [tbl, cols] of Object.entries(tableColumnsMap)) {
      map[tbl] = cols.map((c) => c.name);
    }
    return map;
  }, [tableColumnsMap]);

  const tableName = activeTab?.tableName || '';
  const pkCol = useMemo(() => columns.find((c) => c.isPrimaryKey)?.name || 'id', [columns]);

  const commitCellEdit = async () => {
    if (!editingCell || !activeTab?.result || !tableName) return;
    const row = activeTab.result.rows[editingCell.rowIdx];
    const pkVal = row?.[pkCol];
    if (pkVal === undefined) {
      setNotice(`缺少主键列 (${pkCol})，请通过 SQL 更新`);
      setEditingCell(null);
      return;
    }
    const quotedVal =
      editingCell.val === 'NULL'
        ? 'NULL'
        : /^-?\d+(\.\d+)?$/.test(editingCell.val)
          ? editingCell.val
          : `'${editingCell.val.replace(/'/g, "''")}'`;
    const quotedPk = typeof pkVal === 'number' ? pkVal : `'${String(pkVal).replace(/'/g, "''")}'`;
    const updateSql = `UPDATE ${tableName} SET ${editingCell.col} = ${quotedVal} WHERE ${pkCol} = ${quotedPk};`;

    try {
      await api.runQuery(connId, updateSql, 'DATA_EDIT');
      setNotice(`已更新 ${tableName}.${editingCell.col} 并记入审计日志`);
      setEditingCell(null);
      onRunTab(activeTab);
    } catch (err) {
      setNotice(`更新失败: ${(err as Error).message}`);
    }
  };

  const handleDeleteRow = async (row: Record<string, unknown>) => {
    if (!tableName || row[pkCol] === undefined) return;
    const pkVal = typeof row[pkCol] === 'number' ? row[pkCol] : `'${String(row[pkCol]).replace(/'/g, "''")}'`;
    const delSql = `DELETE FROM ${tableName} WHERE ${pkCol} = ${pkVal};`;
    try {
      await api.runQuery(connId, delSql, 'DATA_EDIT');
      setNotice(`已删除 ${pkCol}=${pkVal} 并记入审计日志`);
      onRunTab(activeTab);
    } catch (err) {
      setNotice(`删除失败: ${(err as Error).message}`);
    }
  };

  const renderDataGrid = (tab: WorkspaceTabItem, showDelete: boolean) => {
    const res = tab.result;
    if (tab.error) {
      return (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 font-mono">
          {tab.error}
        </div>
      );
    }
    if (!res || res.columns.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-[#FAF8F5]/40">
          {res?.message || '暂无数据，请执行查询或点击刷新'}
        </div>
      );
    }
    return (
      <div className="flex-1 overflow-auto rounded-xl border border-white/10">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-white/5 sticky top-0">
            <tr>
              {res.columns.map((c) => (
                <th key={c} className="px-3 py-2 font-mono text-[11px] text-[#F97316] border-b border-white/10">
                  {c}
                </th>
              ))}
              {showDelete && <th className="px-2 py-2 border-b border-white/10 w-10" />}
            </tr>
          </thead>
          <tbody>
            {res.rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-white/[0.04] border-b border-white/5">
                {res.columns.map((c) => {
                  const isEditing = editingCell?.rowIdx === idx && editingCell?.col === c;
                  return (
                    <td
                      key={c}
                      onDoubleClick={() =>
                        showDelete &&
                        setEditingCell({ rowIdx: idx, col: c, val: row[c] === null ? 'NULL' : String(row[c]) })
                      }
                      className="px-3 py-1.5 font-mono text-[#FAF8F5]/85 whitespace-nowrap max-w-[260px] truncate cursor-text"
                    >
                      {isEditing ? (
                        <input
                          autoFocus
                          value={editingCell.val}
                          onChange={(e) => setEditingCell({ ...editingCell, val: e.target.value })}
                          onBlur={commitCellEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCellEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-[#141416] border border-[#F97316] text-xs w-full focus:outline-none"
                        />
                      ) : row[c] === null ? (
                        <span className="text-[#FAF8F5]/30 italic">NULL</span>
                      ) : (
                        String(row[c])
                      )}
                    </td>
                  );
                })}
                {showDelete && (
                  <td className="px-2 py-1 text-right">
                    <button
                      onClick={() => handleDeleteRow(row)}
                      title="删除此行"
                      className="p-1 rounded hover:bg-red-500/20 text-[#FAF8F5]/35 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-2.5 min-w-0 min-h-0">
      {/* Workspace Tabs Bar */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map((t) => {
            const active = t.id === activeTab?.id;
            return (
              <div
                key={t.id}
                onClick={() => onSelectTab(t.id)}
                className={`px-3 py-1.5 rounded-full text-xs flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                  active
                    ? 'bg-[#FAF8F5] text-[#141416] font-semibold shadow'
                    : 'glass-pill text-[#FAF8F5]/75 hover:text-[#FAF8F5]'
                }`}
              >
                {t.kind === 'table' ? (
                  <Table2 className="w-3.5 h-3.5 text-[#EA580C]" />
                ) : (
                  <FileCode2 className="w-3.5 h-3.5 text-[#EA580C]" />
                )}
                <span>{t.title}</span>
                {tabs.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(t.id);
                    }}
                    className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={onNewScript}
            className="glass-pill px-2.5 py-1.5 rounded-full text-xs text-[#F97316] flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建 SQL 脚本</span>
          </button>
        </div>

        <button
          onClick={onToggleDrawer}
          className={`glass-pill px-3 py-1.5 rounded-full text-[11px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 ${
            drawerOpen ? 'border-[#EA580C]/60 text-[#F97316]' : 'text-[#FAF8F5]/80'
          }`}
        >
          <PanelRightOpen className="w-3.5 h-3.5" />
          <span>{drawerOpen ? '收起结构/索引' : '表结构/索引'}</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex gap-3 min-h-0">
        {activeTab?.kind === 'table' ? (
          <div className="flex-1 glass-obsidian rounded-2xl p-3.5 flex flex-col gap-2.5 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onRunTab(activeTab)}
                  className="glass-pill px-2.5 py-1 rounded-full text-xs flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-[#F97316]" />
                  <span>刷新</span>
                </button>
                <input
                  value={activeTab.whereClause || ''}
                  onChange={(e) => onUpdateTab(activeTab.id, { whereClause: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && onRunTab(activeTab)}
                  placeholder="WHERE 过滤条件 (例如 status='pending')，按 Enter 过滤"
                  className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono w-72 focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  onClick={() => tableName && onOpenImport(tableName)}
                  className="glass-btn-orange px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>导入数据</span>
                </button>
                {activeTab.result && activeTab.result.rows.length > 0 && (
                  <>
                    <button
                      onClick={() => exportAsCsv(tableName, activeTab.result!.columns, activeTab.result!.rows)}
                      className="glass-pill px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[#F97316]" />
                      CSV
                    </button>
                    <button
                      onClick={() => exportAsJson(tableName, activeTab.result!.rows)}
                      className="glass-pill px-2.5 py-1 rounded-full text-[11px] cursor-pointer"
                    >
                      JSON
                    </button>
                    <button
                      onClick={() => exportAsSql(tableName, activeTab.result!.columns, activeTab.result!.rows)}
                      className="glass-pill px-2.5 py-1 rounded-full text-[11px] cursor-pointer"
                    >
                      SQL
                    </button>
                  </>
                )}
              </div>
            </div>

            {notice && (
              <div className="px-3 py-1 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/30 text-[11px] text-[#FAF8F5]">
                {notice}
              </div>
            )}

            {renderDataGrid(activeTab, true)}
          </div>
        ) : (
          activeTab && (
            <div className="flex-1 flex flex-col gap-3 min-w-0 min-h-0">
              <div
                className={`glass-obsidian rounded-2xl p-3.5 flex flex-col ${
                  editorExpanded ? 'flex-1' : 'h-[52%] min-h-[260px]'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#FAF8F5]">SQL 脚本编辑器</span>
                    <span className="text-[11px] text-[#FAF8F5]/40">
                      {activeTab.selectedSql?.trim()
                        ? '已选中文本 · 按 ⌘+Enter 仅运行选中 SQL'
                        : '⌘+Enter 执行 · 选中部分语句可单独运行'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onRunTab(activeTab)}
                      className="glass-btn-orange px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                    >
                      {activeTab.selectedSql?.trim() ? '运行选中 SQL' : '运行全部'}
                    </button>
                    <button
                      onClick={() => onUpdateTab(activeTab.id, { sql: formatSqlQuick(activeTab.sql) })}
                      className="glass-pill px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Wand2 className="w-3 h-3 text-[#F97316]" />
                      <span>格式化</span>
                    </button>
                    <button
                      onClick={() => setEditorExpanded((e) => !e)}
                      className="glass-pill px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      {editorExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                      <span>{editorExpanded ? '恢复分屏' : '放大编辑区'}</span>
                    </button>
                  </div>
                </div>
                <div className="flex-1 rounded-xl overflow-hidden border border-white/10 bg-[#121215]/85">
                  <CodeMirror
                    value={activeTab.sql}
                    height="100%"
                    theme="dark"
                    extensions={[sqlLang({ schema: schemaCompletion })]}
                    onChange={(val) => onUpdateTab(activeTab.id, { sql: val })}
                    onUpdate={(vu) => {
                      if (vu.selectionSet) {
                        const sel = vu.state.selection.main;
                        const text = sel.empty ? '' : vu.state.sliceDoc(sel.from, sel.to);
                        if (text !== (activeTab.selectedSql || '')) {
                          onUpdateTab(activeTab.id, { selectedSql: text });
                        }
                      }
                    }}
                    className="h-full text-xs font-mono"
                  />
                </div>
              </div>

              {!editorExpanded && (
                <div className="glass-obsidian rounded-2xl p-3.5 flex-1 flex flex-col min-h-[160px] overflow-hidden">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#FAF8F5]">
                      查询结果 {activeTab.result ? `(${activeTab.result.rows.length} 行 · ${activeTab.result.durationMs}ms)` : ''}
                    </span>
                    {activeTab.result && activeTab.result.rows.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <button
                          onClick={() => exportAsCsv('query_result', activeTab.result!.columns, activeTab.result!.rows)}
                          className="glass-pill px-2 py-0.5 rounded-full cursor-pointer"
                        >
                          导出 CSV
                        </button>
                        <button
                          onClick={() => exportAsJson('query_result', activeTab.result!.rows)}
                          className="glass-pill px-2 py-0.5 rounded-full cursor-pointer"
                        >
                          JSON
                        </button>
                        <button
                          onClick={() => exportAsSql('query_result', activeTab.result!.columns, activeTab.result!.rows)}
                          className="glass-pill px-2 py-0.5 rounded-full cursor-pointer"
                        >
                          SQL
                        </button>
                      </div>
                    )}
                  </div>
                  {renderDataGrid(activeTab, false)}
                </div>
              )}
            </div>
          )
        )}

        <QuickSchemaDrawer
          open={drawerOpen}
          onClose={onToggleDrawer}
          connId={connId}
          table={tableName || Object.keys(tableColumnsMap)[0] || ''}
          columns={columns}
          indexes={indexes}
          onApplied={onSchemaApplied}
        />
      </div>

      {/* Bottom Audit Log Strip */}
      <div className="glass-obsidian rounded-2xl px-4 py-2.5 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
            <span className="text-xs font-semibold text-[#FAF8F5]">SQL Audit & Operation Log</span>
          </div>
          <button onClick={onOpenAuditTab} className="glass-pill px-3 py-0.5 rounded-full text-[11px] text-[#FAF8F5]/80 cursor-pointer">
            Retention: {retentionDays} Days (自定义) →
          </button>
        </div>
        <div className="space-y-1 max-h-[80px] overflow-y-auto">
          {recentLogs.slice(0, 2).map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-3 px-2.5 py-1 rounded-xl bg-white/[0.03] text-[11px]">
              <span className="text-[#FAF8F5]/45 font-mono shrink-0">{new Date(log.created_at).toLocaleTimeString()}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#F97316] font-mono shrink-0">{log.source_ip}</span>
              <span className="flex-1 font-mono text-[#FAF8F5]/85 truncate">{log.sql_text}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${log.status === 'ERROR' ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                {log.status}
              </span>
              <button onClick={() => onInspectLog(log)} className="glass-pill px-2 py-0.5 rounded-full text-[10px] flex items-center gap-1 cursor-pointer shrink-0">
                <Eye className="w-3 h-3" />
                <span>Inspect</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
