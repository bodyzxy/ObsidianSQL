import { AnimatePresence, motion } from 'framer-motion';
import { Check, KeyRound, ListTree, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ColumnSchema, IndexInfo } from '../types';

interface QuickSchemaDrawerProps {
  open: boolean;
  onClose: () => void;
  connId: string;
  table: string;
  columns: ColumnSchema[];
  indexes: IndexInfo[];
  onApplied: () => void;
}

export function QuickSchemaDrawer({
  open,
  onClose,
  connId,
  table,
  columns,
  indexes,
  onApplied,
}: QuickSchemaDrawerProps) {
  const [subTab, setSubTab] = useState<'columns' | 'indexes'>('columns');
  const [drafts, setDrafts] = useState<Record<string, { type: string; nullable: boolean; defaultValue: string }>>({});
  const [savingCol, setSavingCol] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, { type: string; nullable: boolean; defaultValue: string }> = {};
    for (const c of columns) {
      next[c.name] = { type: c.type, nullable: c.nullable, defaultValue: c.defaultValue ?? '' };
    }
    setDrafts(next);
  }, [columns, table]);

  const handleApply = async (col: ColumnSchema) => {
    const d = drafts[col.name];
    if (!d) return;
    setSavingCol(col.name);
    setNotice(null);
    try {
      await api.alterColumn(connId, table, {
        columnName: col.name,
        newType: d.type.trim() || col.type,
        nullable: d.nullable,
        defaultValue: d.defaultValue.trim() === '' ? null : d.defaultValue.trim(),
      });
      setNotice(`已更新 ${table}.${col.name} 结构并记入审计日志`);
      onApplied();
    } catch (err) {
      setNotice(`修改失败: ${(err as Error).message}`);
    } finally {
      setSavingCol(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, x: 36, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 36, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="glass-warm rounded-2xl w-[420px] shrink-0 p-4 flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-black/10">
            <div>
              <div className="text-sm font-semibold text-[#141416] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Quick Schema: {table || '未选择表'}</span>
              </div>
              <div className="text-[11px] text-[#141416]/55">直接修改类型长度（如 char(50)→char(100)）与默认值</div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-black/5 text-[#141416]/60 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-2.5 flex gap-1 p-1 rounded-full bg-black/[0.06]">
            <button
              onClick={() => setSubTab('columns')}
              className={`flex-1 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                subTab === 'columns' ? 'bg-white text-[#141416] shadow-sm' : 'text-[#141416]/60'
              }`}
            >
              字段 ({columns.length})
            </button>
            <button
              onClick={() => setSubTab('indexes')}
              className={`flex-1 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                subTab === 'indexes' ? 'bg-white text-[#141416] shadow-sm' : 'text-[#141416]/60'
              }`}
            >
              索引 ({indexes.length})
            </button>
          </div>

          {notice && (
            <div className="mt-2 px-3 py-1.5 rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/25 text-[11px] text-[#C2410C] font-medium">
              {notice}
            </div>
          )}

          <div className="mt-2.5 flex-1 overflow-y-auto space-y-2 pr-1">
            {subTab === 'columns' ? (
              columns.map((col) => {
                const d = drafts[col.name] ?? {
                  type: col.type,
                  nullable: col.nullable,
                  defaultValue: col.defaultValue ?? '',
                };
                const changed =
                  d.type !== col.type ||
                  d.nullable !== col.nullable ||
                  d.defaultValue !== (col.defaultValue ?? '');
                return (
                  <div
                    key={col.name}
                    className="p-2.5 rounded-xl bg-black/[0.035] border border-black/[0.06] flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#141416] flex items-center gap-1 truncate">
                        {col.isPrimaryKey && <KeyRound className="w-3 h-3 text-[#EA580C] shrink-0" />}
                        {col.name}
                      </span>
                      <input
                        value={d.type}
                        onChange={(e) =>
                          setDrafts((p) => ({ ...p, [col.name]: { ...d, type: e.target.value } }))
                        }
                        className="w-32 px-2 py-0.5 rounded-full bg-white border border-black/10 text-[11px] font-mono text-[#141416] focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1 text-[11px] text-[#141416]/70 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={d.nullable}
                          onChange={(e) =>
                            setDrafts((p) => ({ ...p, [col.name]: { ...d, nullable: e.target.checked } }))
                          }
                          className="accent-[#EA580C]"
                        />
                        Null
                      </label>
                      <input
                        type="text"
                        value={d.defaultValue}
                        placeholder="默认值 (留空=NULL)"
                        onChange={(e) =>
                          setDrafts((p) => ({ ...p, [col.name]: { ...d, defaultValue: e.target.value } }))
                        }
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-full bg-white border border-black/10 text-[11px] font-mono text-[#141416] focus:outline-none focus:border-[#EA580C]"
                      />
                      {changed && (
                        <button
                          onClick={() => handleApply(col)}
                          disabled={savingCol === col.name}
                          className="glass-btn-orange px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>{savingCol === col.name ? '...' : '应用'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : indexes.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#141416]/45">该表暂无索引记录</div>
            ) : (
              indexes.map((idx) => (
                <div
                  key={idx.name}
                  className="p-2.5 rounded-xl bg-black/[0.035] border border-black/[0.06] flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#141416] flex items-center gap-1.5">
                      <ListTree className="w-3.5 h-3.5 text-[#EA580C]" />
                      {idx.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#C2410C] text-[10px] font-semibold">
                      {idx.primary ? 'PRIMARY' : idx.unique ? 'UNIQUE' : 'INDEX'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#141416]/65">
                    列：{idx.columns.length > 0 ? idx.columns.join(', ') : '(隐式主键/约束)'}
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
