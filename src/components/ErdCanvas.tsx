import { KeyRound, Network } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ErdNode } from '../types';

export function ErdCanvas({ connId }: { connId: string }) {
  const [nodes, setNodes] = useState<ErdNode[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!connId) return;
    setLoading(true);
    api
      .getErd(connId)
      .then((res) => setNodes(res.nodes))
      .finally(() => setLoading(false));
  }, [connId]);

  if (loading) {
    return <div className="flex-1 flex items-center justify-center text-xs text-[#FAF8F5]/50">正在生成 ER 关系图...</div>;
  }

  const edges = nodes.flatMap((n) =>
    n.foreignKeys.map((fk) => ({
      from: n.name,
      fromCol: fk.column,
      to: fk.refTable,
      toCol: fk.refColumn,
    }))
  );

  return (
    <div className="flex-1 flex flex-col gap-3 overflow-auto p-1">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
        <div className="flex items-center gap-2 text-[#FAF8F5]">
          <Network className="w-4 h-4 text-[#F97316]" />
          <span className="font-semibold">实体关系图 (ER Diagram)</span>
          <span className="text-[#FAF8F5]/50">· {nodes.length} 张表 · {edges.length} 条外键关联</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {edges.map((e, i) => (
            <span key={i} className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#F97316] font-mono text-[10px]">
              {e.from}.{e.fromCol} → {e.to}.{e.toCol}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {nodes.map((node) => (
          <div key={node.name} className="rounded-xl bg-[#16161a] border border-white/15 overflow-hidden shadow-lg">
            <div className="px-3 py-2 bg-gradient-to-r from-[#EA580C]/25 to-transparent border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#FAF8F5]">{node.name}</span>
              <span className="text-[10px] text-[#FAF8F5]/50">{node.columns.length} cols</span>
            </div>
            <div className="p-2 space-y-1">
              {node.columns.map((c) => {
                const isFk = node.foreignKeys.some((fk) => fk.column === c.name);
                return (
                  <div
                    key={c.name}
                    className="flex items-center justify-between px-2 py-1 rounded bg-white/[0.025] text-[11px] font-mono"
                  >
                    <span className="flex items-center gap-1.5 text-[#FAF8F5]/90">
                      {c.isPrimaryKey && <KeyRound className="w-3 h-3 text-[#F97316]" />}
                      {isFk && <span className="text-[9px] px-1 rounded bg-sky-500/20 text-sky-300">FK</span>}
                      {c.name}
                    </span>
                    <span className="text-[#FAF8F5]/45">{c.type}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
