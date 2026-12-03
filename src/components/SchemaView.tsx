import { Check, Code2, KeyRound, ListTree, Network, Plus, Table2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ColumnSchema, ForeignKeyInfo, IndexInfo } from '../types';
import { ErdCanvas } from './ErdCanvas';

interface SchemaViewProps {
  connId: string;
  table: string;
  columns: ColumnSchema[];
  indexes: IndexInfo[];
  foreignKeys: ForeignKeyInfo[];
  ddl: string;
  onRefresh: () => void;
}

type SchemaSubTab = 'columns' | 'indexes' | 'ddl' | 'erd';

export function SchemaView({ connId, table, columns, indexes, foreignKeys, ddl, onRefresh }: SchemaViewProps) {
  const [subTab, setSubTab] = useState<SchemaSubTab>('columns');
  const [drafts, setDrafts] = useState<
    Record<string, { newName: string; type: string; nullable: boolean; defaultValue: string }>
  >({});
  const [ddlPreview, setDdlPreview] = useState<string>('');
  const [message, setMessage] = useState<string | null>(null);

  const [newCol, setNewCol] = useState({ name: '', type: 'VARCHAR(100)', nullable: true, defaultValue: '' });
  const [newIdx, setNewIdx] = useState({ name: '', columns: '', unique: false });

  useEffect(() => {
    const map: Record<string, { newName: string; type: string; nullable: boolean; defaultValue: string }> = {};
    for (const c of columns) {
      map[c.name] = { newName: c.name, type: c.type, nullable: c.nullable, defaultValue: c.defaultValue ?? '' };
    }
    setDrafts(map);
    setDdlPreview('');
  }, [columns, table]);

  const buildSpec = (colName: string) => {
    const d = drafts[colName];
    return {
      columnName: colName,
      newName: d.newName.trim() !== colName ? d.newName.trim() : undefined,
      newType: d.type.trim(),
      nullable: d.nullable,
      defaultValue: d.defaultValue.trim() === '' ? null : d.defaultValue.trim(),
    };
  };

  const previewAlter = async (colName: string) => {
    try {
      const res = await api.alterColumn(connId, table, buildSpec(colName), true);
      setDdlPreview(res.sql);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const applyAlter = async (colName: string) => {
    try {
      const res = await api.alterColumn(connId, table, buildSpec(colName));
      setDdlPreview(res.sql);
      setMessage(`已应用 ${table}.${colName} 结构变更，并记入审计日志`);
      onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const handleAddColumn = async () => {
    if (!newCol.name.trim()) return;
    try {
      await api.addColumn(connId, table, {
        name: newCol.name.trim(),
        type: newCol.type.trim() || 'VARCHAR(100)',
        nullable: newCol.nullable,
        defaultValue: newCol.defaultValue.trim() || null,
      });
      setNewCol({ name: '', type: 'VARCHAR(100)', nullable: true, defaultValue: '' });
      setMessage(`已新增字段 ${newCol.name} 并记入审计日志`);
      onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const handleDropColumn = async (colName: string) => {
    try {
      await api.dropColumn(connId, table, colName);
      setMessage(`已删除字段 ${colName} 并记入审计日志`);
      onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const handleCreateIndex = async () => {
    const cols = newIdx.columns
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!newIdx.name.trim() || cols.length === 0) return setMessage('请输入索引名和字段名');
    try {
      await api.createIndex(connId, table, { name: newIdx.name.trim(), columns: cols, unique: newIdx.unique });
      setNewIdx({ name: '', columns: '', unique: false });
      setMessage(`已创建索引 ${newIdx.name} 并记入审计日志`);
      onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const handleDropIndex = async (idxName: string) => {
    try {
      await api.dropIndex(connId, table, idxName);
      setMessage(`已删除索引 ${idxName} 并记入审计日志`);
      onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-3 min-w-0 min-h-0 overflow-hidden">
      <div className="glass-obsidian rounded-2xl p-4 flex-1 flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-[#F97316]" />
            <h2 className="text-sm font-semibold text-[#FAF8F5]">表结构设计器 · {table || '请选择表'}</h2>
          </div>

          <div className="glass-pill rounded-full p-1 flex items-center gap-1 text-[11px]">
            {[
              { id: 'columns', label: `字段 (${columns.length})`, icon: Table2 },
              { id: 'indexes', label: `索引 (${indexes.length})`, icon: ListTree },
              { id: 'ddl', label: '外键与 DDL', icon: Code2 },
              { id: 'erd', label: 'ER 关系图', icon: Network },
            ].map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id as SchemaSubTab)}
                  className={`px-3 py-1 rounded-full flex items-center gap-1 cursor-pointer transition-colors ${
                    active ? 'bg-[#FAF8F5] text-[#141416] font-semibold' : 'text-[#FAF8F5]/70 hover:text-[#FAF8F5]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {message && (
          <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/35 text-xs text-[#FAF8F5]">
            {message}
          </div>
        )}

        {subTab === 'columns' && (
          <>
            <div className="mt-3 flex-1 overflow-auto rounded-xl border border-white/10">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-white/5 sticky top-0">
                  <tr className="text-[#FAF8F5]/60">
                    <th className="px-3 py-2">字段名</th>
                    <th className="px-3 py-2">数据类型/长度 (如 char(100))</th>
                    <th className="px-3 py-2">NULL</th>
                    <th className="px-3 py-2">默认值</th>
                    <th className="px-3 py-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((c) => {
                    const d = drafts[c.name] ?? {
                      newName: c.name,
                      type: c.type,
                      nullable: c.nullable,
                      defaultValue: c.defaultValue ?? '',
                    };
                    return (
                      <tr key={c.name} className="border-t border-white/5 hover:bg-white/[0.03]">
                        <td className="px-3 py-1.5">
                          <div className="flex items-center gap-1.5">
                            {c.isPrimaryKey && <KeyRound className="w-3.5 h-3.5 text-[#F97316] shrink-0" />}
                            <input
                              value={d.newName}
                              onChange={(e) => setDrafts((p) => ({ ...p, [c.name]: { ...d, newName: e.target.value } }))}
                              className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-xs w-32 focus:outline-none focus:border-[#F97316]"
                            />
                          </div>
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            value={d.type}
                            onChange={(e) => setDrafts((p) => ({ ...p, [c.name]: { ...d, type: e.target.value } }))}
                            className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-xs w-36 focus:outline-none focus:border-[#F97316]"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="checkbox"
                            checked={d.nullable}
                            onChange={(e) => setDrafts((p) => ({ ...p, [c.name]: { ...d, nullable: e.target.checked } }))}
                            className="accent-[#EA580C] cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            value={d.defaultValue}
                            placeholder="NULL"
                            onChange={(e) =>
                              setDrafts((p) => ({ ...p, [c.name]: { ...d, defaultValue: e.target.value } }))
                            }
                            className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-xs w-40 focus:outline-none focus:border-[#F97316]"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right space-x-1.5 whitespace-nowrap">
                          <button onClick={() => previewAlter(c.name)} className="glass-pill px-2.5 py-1 rounded-full text-[11px] cursor-pointer">
                            预览 DDL
                          </button>
                          <button onClick={() => applyAlter(c.name)} className="glass-btn-orange px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer">
                            <Check className="w-3 h-3 inline mr-0.5" />应用
                          </button>
                          {!c.isPrimaryKey && (
                            <button
                              onClick={() => handleDropColumn(c.name)}
                              className="p-1.5 rounded-full hover:bg-red-500/20 text-[#FAF8F5]/45 hover:text-red-300 cursor-pointer"
                              title="删除字段"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#F97316] font-semibold flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />新增字段:
              </span>
              <input
                value={newCol.name}
                onChange={(e) => setNewCol({ ...newCol, name: e.target.value })}
                placeholder="字段名"
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono w-32"
              />
              <input
                value={newCol.type}
                onChange={(e) => setNewCol({ ...newCol, type: e.target.value })}
                placeholder="如 char(100)"
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono w-32"
              />
              <label className="flex items-center gap-1 text-[#FAF8F5]/70">
                <input
                  type="checkbox"
                  checked={newCol.nullable}
                  onChange={(e) => setNewCol({ ...newCol, nullable: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                NULL
              </label>
              <input
                value={newCol.defaultValue}
                onChange={(e) => setNewCol({ ...newCol, defaultValue: e.target.value })}
                placeholder="默认值"
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono w-32"
              />
              <button onClick={handleAddColumn} className="glass-btn-orange px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer">
                添加字段
              </button>
            </div>

            {ddlPreview && (
              <pre className="mt-2 p-2.5 rounded-xl bg-[#121215] border border-white/10 text-[11px] font-mono text-[#F97316] whitespace-pre-wrap max-h-24 overflow-y-auto">
                {ddlPreview}
              </pre>
            )}
          </>
        )}

        {subTab === 'indexes' && (
          <div className="mt-3 flex-1 flex flex-col gap-3 overflow-hidden">
            <div className="flex-1 overflow-auto rounded-xl border border-white/10">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-white/5 sticky top-0">
                  <tr className="text-[#FAF8F5]/60">
                    <th className="px-3 py-2.5">索引名</th>
                    <th className="px-3 py-2.5">包含字段</th>
                    <th className="px-3 py-2.5">类型</th>
                    <th className="px-3 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {indexes.map((idx) => (
                    <tr key={idx.name} className="border-t border-white/5">
                      <td className="px-3 py-2 font-mono text-[#FAF8F5]">{idx.name}</td>
                      <td className="px-3 py-2 font-mono text-[#FAF8F5]/80">{idx.columns.join(', ') || '(隐式)'}</td>
                      <td className="px-3 py-2">
                        <span className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#F97316] text-[10px] font-semibold">
                          {idx.primary ? 'PRIMARY' : idx.unique ? 'UNIQUE' : 'INDEX'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {!idx.primary && (
                          <button
                            onClick={() => handleDropIndex(idx.name)}
                            className="glass-pill px-2.5 py-1 rounded-full text-[11px] text-red-300 cursor-pointer"
                          >
                            删除索引
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#F97316] font-semibold">新建索引:</span>
              <input
                value={newIdx.name}
                onChange={(e) => setNewIdx({ ...newIdx, name: e.target.value })}
                placeholder="索引名 (如 idx_orders_status)"
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono w-48"
              />
              <input
                value={newIdx.columns}
                onChange={(e) => setNewIdx({ ...newIdx, columns: e.target.value })}
                placeholder="字段列表 (逗号分隔，如 status, created_at)"
                className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono flex-1 min-w-[200px]"
              />
              <label className="flex items-center gap-1 text-[#FAF8F5]/75">
                <input
                  type="checkbox"
                  checked={newIdx.unique}
                  onChange={(e) => setNewIdx({ ...newIdx, unique: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                UNIQUE
              </label>
              <button onClick={handleCreateIndex} className="glass-btn-orange px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer">
                创建索引
              </button>
            </div>
          </div>
        )}

        {subTab === 'ddl' && (
          <div className="mt-3 flex-1 grid grid-cols-1 lg:grid-cols-2 gap-3 overflow-auto">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <div className="text-xs font-semibold text-[#FAF8F5] mb-2">外键关联 ({foreignKeys.length})</div>
              {foreignKeys.length === 0 ? (
                <div className="text-xs text-[#FAF8F5]/40">暂无外键约束</div>
              ) : (
                <div className="space-y-1.5 text-xs font-mono">
                  {foreignKeys.map((fk, i) => (
                    <div key={i} className="p-2 rounded-lg bg-white/[0.03] border border-white/5 flex justify-between">
                      <span>{fk.column} → {fk.refTable}.{fk.refColumn}</span>
                      <span className="text-[#F97316] text-[10px]">ON DELETE {fk.onDelete || 'NO ACTION'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 rounded-xl bg-[#121215] border border-white/10">
              <div className="text-xs font-semibold text-[#FAF8F5] mb-2">建表语句 (CREATE TABLE DDL)</div>
              <pre className="text-xs font-mono text-[#F97316] whitespace-pre-wrap">{ddl || '-- 该引擎暂未返回 DDL'}</pre>
            </div>
          </div>
        )}

        {subTab === 'erd' && <ErdCanvas connId={connId} />}
      </div>
    </div>
  );
}
