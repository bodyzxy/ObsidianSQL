import { AnimatePresence, motion } from 'framer-motion';
import { FileUp, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  connId: string;
  table: string;
  onImported: () => void;
}

function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    const row: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      row[h] = vals[i] ?? '';
    });
    return row;
  });
}

export function ImportModal({ open, onClose, connId, table, onImported }: ImportModalProps) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [rawSql, setRawSql] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setStatus(null);
    const text = await file.text();
    if (file.name.endsWith('.json')) {
      const parsed = JSON.parse(text);
      setRows(Array.isArray(parsed) ? parsed : []);
      setRawSql('');
    } else if (file.name.endsWith('.csv')) {
      setRows(parseCsv(text));
      setRawSql('');
    } else {
      setRawSql(text);
      setRows([]);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setStatus(null);
    try {
      const res = await api.importTableData(connId, table, rawSql ? { sql: rawSql } : { rows });
      setStatus(`导入成功！共处理 ${res.count} 条记录 (${res.durationMs}ms)，已记入审计日志`);
      onImported();
      setTimeout(onClose, 900);
    } catch (err) {
      setStatus(`导入失败: ${(err as Error).message}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            className="glass-warm rounded-2xl max-w-xl w-full p-5 text-[#141416]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#EA580C]" />
                <h3 className="text-sm font-semibold">导入数据到表：{table}</h3>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="mt-4 flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-black/15 hover:border-[#EA580C] bg-black/[0.02] cursor-pointer">
              <FileUp className="w-6 h-6 text-[#EA580C]" />
              <span className="text-xs font-medium">
                {fileName ? `已选择: ${fileName}` : '点击选择 CSV / JSON / SQL 文件'}
              </span>
              <input
                type="file"
                accept=".csv,.json,.sql"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
            </label>

            {rows.length > 0 && (
              <div className="mt-3 text-xs text-black/70">
                解析成功：共 <span className="font-semibold text-[#EA580C]">{rows.length}</span> 行数据，字段：{Object.keys(rows[0]).join(', ')}
              </div>
            )}
            {rawSql && (
              <pre className="mt-3 p-2.5 rounded-xl bg-[#141416] text-[#FAF8F5] text-[11px] font-mono max-h-32 overflow-y-auto">
                {rawSql.slice(0, 800)}
              </pre>
            )}

            {status && (
              <div className="mt-3 px-3 py-2 rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/30 text-xs text-[#C2410C]">
                {status}
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button onClick={onClose} className="px-4 py-1.5 rounded-full border border-black/15 text-xs cursor-pointer">
                取消
              </button>
              <button
                onClick={handleImport}
                disabled={importing || (rows.length === 0 && !rawSql)}
                className="glass-btn-orange px-5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {importing ? '导入中...' : '开始导入'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
