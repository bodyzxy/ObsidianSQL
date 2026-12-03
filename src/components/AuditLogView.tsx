import { Clock, Eye, Search, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { AuditLogEntry } from '../types';

interface AuditLogViewProps {
  logs: AuditLogEntry[];
  retentionDays: number;
  onUpdateRetention: (days: number) => void;
  onFilterChange: (filters: { search: string; ip: string; status: string }) => void;
  onInspectLog: (log: AuditLogEntry) => void;
}

export function AuditLogView({
  logs,
  retentionDays,
  onUpdateRetention,
  onFilterChange,
  onInspectLog,
}: AuditLogViewProps) {
  const [search, setSearch] = useState('');
  const [ip, setIp] = useState('');
  const [status, setStatus] = useState('ALL');
  const [customDays, setCustomDays] = useState(String(retentionDays));

  const applyFilters = (next: { search?: string; ip?: string; status?: string }) => {
    const s = next.search ?? search;
    const i = next.ip ?? ip;
    const st = next.status ?? status;
    onFilterChange({ search: s, ip: i, status: st });
  };

  return (
    <div className="flex-1 glass-obsidian rounded-2xl p-4 flex flex-col gap-3 min-w-0 min-h-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <h2 className="text-sm font-semibold text-[#FAF8F5] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#F97316]" />
            <span>全量 SQL 审计与操作溯源日志</span>
          </h2>
          <p className="text-[11px] text-[#FAF8F5]/50">
            记录所有查询、表结构修改与数据变更的完整 SQL 及执行机器 IP，用于过错追溯与数据恢复
          </p>
        </div>

        <div className="flex items-center gap-2 glass-pill px-3 py-1.5 rounded-full">
          <Clock className="w-3.5 h-3.5 text-[#F97316]" />
          <span className="text-xs text-[#FAF8F5]/80">日志保留天数:</span>
          <input
            type="number"
            min={1}
            max={3650}
            value={customDays}
            onChange={(e) => setCustomDays(e.target.value)}
            className="w-14 px-2 py-0.5 rounded-full bg-black/40 border border-white/15 text-xs text-center font-mono text-[#FAF8F5]"
          />
          <span className="text-xs text-[#FAF8F5]/60">天</span>
          <button
            onClick={() => onUpdateRetention(Number(customDays) || 7)}
            className="glass-btn-orange px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer"
          >
            保存
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#FAF8F5]/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              applyFilters({ search: e.target.value });
            }}
            placeholder="搜索 SQL 语句、库名或连接名..."
            className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-[#FAF8F5] focus:outline-none focus:border-[#F97316]"
          />
        </div>
        <input
          value={ip}
          onChange={(e) => {
            setIp(e.target.value);
            applyFilters({ ip: e.target.value });
          }}
          placeholder="按执行机器 IP 筛选 (如 192.168...)"
          className="w-56 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-[#FAF8F5] focus:outline-none focus:border-[#F97316]"
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            applyFilters({ status: e.target.value });
          }}
          className="px-3 py-1.5 rounded-full bg-[#1a1a1e] border border-white/10 text-xs text-[#FAF8F5]"
        >
          <option value="ALL">全部状态</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="APPLIED">APPLIED</option>
          <option value="ERROR">ERROR</option>
        </select>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-white/10">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-white/5 sticky top-0">
            <tr className="text-[#FAF8F5]/60">
              <th className="px-3 py-2.5">执行时间</th>
              <th className="px-3 py-2.5">执行机器 IP / 主机</th>
              <th className="px-3 py-2.5">目标库</th>
              <th className="px-3 py-2.5">完整 SQL 语句</th>
              <th className="px-3 py-2.5">状态</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-t border-white/5 hover:bg-white/[0.03]">
                <td className="px-3 py-2 font-mono text-[11px] text-[#FAF8F5]/60 whitespace-nowrap">
                  {new Date(log.created_at).toLocaleString()}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#F97316] font-mono text-[11px]">
                    {log.source_ip}
                  </span>
                  <span className="ml-1.5 text-[10px] text-[#FAF8F5]/40">{log.machine_host}</span>
                </td>
                <td className="px-3 py-2 text-[11px] text-[#FAF8F5]/75 whitespace-nowrap">
                  {log.connection_name}
                </td>
                <td className="px-3 py-2 font-mono text-[#FAF8F5]/90 max-w-[420px] truncate">
                  {log.sql_text}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      log.status === 'ERROR'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {log.status} · {log.duration_ms}ms
                  </span>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button
                    onClick={() => onInspectLog(log)}
                    className="glass-pill px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect / Restore</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
