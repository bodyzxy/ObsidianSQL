import { AnimatePresence, motion } from 'framer-motion';
import { Copy, RotateCcw, X } from 'lucide-react';
import type { AuditLogEntry } from '../types';

interface LogInspectModalProps {
  log: AuditLogEntry | null;
  onClose: () => void;
  onLoadToEditor: (sql: string) => void;
}

export function LogInspectModal({ log, onClose, onLoadToEditor }: LogInspectModalProps) {
  return (
    <AnimatePresence>
      {log && (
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
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="glass-warm rounded-2xl max-w-2xl w-full p-5 text-[#141416]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <div>
                <h3 className="text-sm font-semibold">审计日志详情 #{log.id}</h3>
                <p className="text-[11px] text-black/55">
                  执行机器 IP：<span className="font-mono font-semibold text-[#EA580C]">{log.source_ip}</span> ({log.machine_host}) ·{' '}
                  {new Date(log.created_at).toLocaleString()}
                </p>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3.5 rounded-xl bg-[#141416] text-[#FAF8F5] font-mono text-xs whitespace-pre-wrap max-h-64 overflow-y-auto">
              {log.sql_text}
            </div>

            {log.error_message && (
              <div className="mt-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 font-mono">
                {log.error_message}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                onClick={() => navigator.clipboard.writeText(log.sql_text)}
                className="px-3.5 py-1.5 rounded-full border border-black/15 text-xs font-medium hover:bg-black/5 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>复制 SQL</span>
              </button>
              <button
                onClick={() => {
                  onLoadToEditor(log.sql_text);
                  onClose();
                }}
                className="glass-btn-orange px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>载入工作台恢复/重放</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
