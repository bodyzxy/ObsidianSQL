import { CheckCircle2, Plus, Trash2, Unplug } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';
import type { ConnectionConfig, DbEngine } from '../types';

const ENGINES: { id: DbEngine; label: string; defaultPort?: number }[] = [
  { id: 'mysql', label: 'MySQL', defaultPort: 3306 },
  { id: 'postgresql', label: 'PostgreSQL', defaultPort: 5432 },
  { id: 'sqlite', label: 'SQLite (Local File)' },
  { id: 'mariadb', label: 'MariaDB', defaultPort: 3306 },
  { id: 'tidb', label: 'TiDB', defaultPort: 4000 },
  { id: 'cockroachdb', label: 'CockroachDB', defaultPort: 26257 },
  { id: 'mssql', label: 'SQL Server', defaultPort: 1433 },
  { id: 'oracle', label: 'Oracle', defaultPort: 1521 },
  { id: 'clickhouse', label: 'ClickHouse', defaultPort: 8123 },
  { id: 'redis', label: 'Redis', defaultPort: 6379 },
  { id: 'mongodb', label: 'MongoDB', defaultPort: 27017 },
];

interface ConnectionsViewProps {
  connections: ConnectionConfig[];
  onChanged: () => void;
  onSelectConn: (id: string) => void;
}

export function ConnectionsView({ connections, onChanged, onSelectConn }: ConnectionsViewProps) {
  const [form, setForm] = useState<ConnectionConfig>({
    id: '',
    name: '',
    engine: 'mysql',
    host: '127.0.0.1',
    port: 3306,
    database: '',
    username: 'root',
    password: '',
    filePath: '',
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleEngineChange = (engine: DbEngine) => {
    const meta = ENGINES.find((e) => e.id === engine);
    setForm((f) => ({ ...f, engine, port: meta?.defaultPort }));
  };

  const handleTest = async () => {
    setStatusMsg('正在测试连接...');
    try {
      const res = await api.testConnection(form);
      setStatusMsg(`连接成功: ${res.version || 'OK'}`);
    } catch (err) {
      setStatusMsg(`连接失败: ${(err as Error).message}`);
    }
  };

  const handleSave = async () => {
    if (!form.name.trim()) return setStatusMsg('请输入连接名称');
    const saved = await api.saveConnection(form);
    setStatusMsg(`已保存连接: ${saved.name}`);
    onChanged();
    onSelectConn(saved.id);
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 overflow-hidden">
      <div className="lg:col-span-5 glass-obsidian rounded-2xl p-4 flex flex-col overflow-hidden">
        <h2 className="text-sm font-semibold text-[#FAF8F5] mb-3 flex items-center gap-2">
          <Unplug className="w-4 h-4 text-[#F97316]" />
          <span>已保存的数据库连接 ({connections.length})</span>
        </h2>
        <div className="flex-1 overflow-y-auto space-y-2">
          {connections.map((c) => (
            <div
              key={c.id}
              onClick={() => onSelectConn(c.id)}
              className="p-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#EA580C]/50 flex items-center justify-between cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-[#FAF8F5]">{c.name}</div>
                <div className="text-[11px] text-[#FAF8F5]/50 font-mono">
                  {c.engine.toUpperCase()} · {c.filePath || `${c.host}:${c.port}/${c.database || ''}`}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  api.deleteConnection(c.id).then(onChanged);
                }}
                className="p-1.5 rounded-full hover:bg-red-500/20 text-[#FAF8F5]/45 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 glass-obsidian rounded-2xl p-4 flex flex-col gap-3 overflow-y-auto">
        <div className="text-sm font-semibold text-[#FAF8F5] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#F97316]" />
          <span>新建 / 编辑数据库连接（支持 11 种主流引擎）</span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[#FAF8F5]/60">连接名称</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：生产主库 MySQL"
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F97316]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#FAF8F5]/60">数据库引擎</span>
            <select
              value={form.engine}
              onChange={(e) => handleEngineChange(e.target.value as DbEngine)}
              className="px-3 py-2 rounded-xl bg-[#1a1a1e] border border-white/10"
            >
              {ENGINES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {form.engine === 'sqlite' ? (
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-[#FAF8F5]/60">SQLite 文件绝对路径</span>
            <input
              value={form.filePath || ''}
              onChange={(e) => setForm({ ...form, filePath: e.target.value })}
              placeholder="/path/to/database.db"
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[#FAF8F5]/60">主机 Host</span>
              <input
                value={form.host || ''}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[#FAF8F5]/60">端口 Port</span>
              <input
                type="number"
                value={form.port || ''}
                onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[#FAF8F5]/60">数据库名 / Service</span>
              <input
                value={form.database || ''}
                onChange={(e) => setForm({ ...form, database: e.target.value })}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[#FAF8F5]/60">用户名</span>
              <input
                value={form.username || ''}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-[#FAF8F5]/60">密码</span>
              <input
                type="password"
                value={form.password || ''}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
              />
            </label>
          </div>
        )}

        {statusMsg && (
          <div className="px-3 py-2 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/30 text-xs text-[#FAF8F5]">
            {statusMsg}
          </div>
        )}

        <div className="flex items-center gap-3 mt-auto pt-2">
          <button onClick={handleTest} className="glass-pill px-4 py-2 rounded-full text-xs cursor-pointer">
            <CheckCircle2 className="w-3.5 h-3.5 inline mr-1.5 text-[#F97316]" />
            测试连接
          </button>
          <button onClick={handleSave} className="glass-btn-orange px-5 py-2 rounded-full text-xs font-semibold cursor-pointer">
            保存并切换
          </button>
        </div>
      </div>
    </div>
  );
}
