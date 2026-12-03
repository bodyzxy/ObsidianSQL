import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Request } from 'express';

const DATA_DIR = process.env.OBSIDIAN_DATA_DIR || path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const auditDb = new DatabaseSync(path.join(DATA_DIR, 'audit_logs.db'));

auditDb.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  INSERT OR IGNORE INTO settings (key, value) VALUES ('retention_days', '7');

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    source_ip TEXT NOT NULL,
    machine_host TEXT NOT NULL,
    connection_id TEXT NOT NULL,
    connection_name TEXT NOT NULL,
    engine TEXT NOT NULL,
    database_name TEXT,
    action_type TEXT NOT NULL,
    sql_text TEXT NOT NULL,
    status TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    affected_rows INTEGER NOT NULL DEFAULT 0,
    error_message TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_ip ON audit_logs(source_ip);
`);

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

export function resolveClientIp(req: Request): { ip: string; host: string } {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd)
    ? fwd[0]
    : typeof fwd === 'string'
      ? fwd.split(',')[0].trim()
      : req.socket.remoteAddress || '127.0.0.1';

  const clean = raw.replace(/^::ffff:/, '');
  const isLoopback = clean === '127.0.0.1' || clean === '::1';
  const ip = isLoopback ? getLocalLanIp() : clean;
  return { ip, host: os.hostname() };
}

export function getRetentionDays(): number {
  const row = auditDb.prepare(`SELECT value FROM settings WHERE key = 'retention_days'`).get() as
    | { value: string }
    | undefined;
  const parsed = Number(row?.value ?? 7);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 7;
}

export function setRetentionDays(days: number): number {
  const validDays = Math.max(1, Math.min(3650, Math.floor(days)));
  auditDb
    .prepare(`INSERT INTO settings (key, value) VALUES ('retention_days', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run(String(validDays));
  pruneExpiredLogs(validDays);
  return validDays;
}

export function pruneExpiredLogs(days = getRetentionDays()): number {
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString();
  const res = auditDb.prepare(`DELETE FROM audit_logs WHERE created_at < ?`).run(cutoff);
  return Number(res.changes ?? 0);
}

export interface AuditEntryInput {
  sourceIp: string;
  machineHost: string;
  connectionId: string;
  connectionName: string;
  engine: string;
  databaseName?: string;
  actionType: 'QUERY' | 'SCHEMA_ALTER' | 'DATA_EDIT' | 'DDL';
  sqlText: string;
  status: 'SUCCESS' | 'ERROR' | 'APPLIED';
  durationMs: number;
  affectedRows?: number;
  errorMessage?: string;
}

export function recordAuditLog(entry: AuditEntryInput): void {
  pruneExpiredLogs();
  auditDb
    .prepare(
      `INSERT INTO audit_logs
      (created_at, source_ip, machine_host, connection_id, connection_name, engine, database_name, action_type, sql_text, status, duration_ms, affected_rows, error_message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      new Date().toISOString(),
      entry.sourceIp,
      entry.machineHost,
      entry.connectionId,
      entry.connectionName,
      entry.engine,
      entry.databaseName ?? '',
      entry.actionType,
      entry.sqlText,
      entry.status,
      entry.durationMs,
      entry.affectedRows ?? 0,
      entry.errorMessage ?? null
    );
}

export function queryAuditLogs(filters: {
  search?: string;
  ip?: string;
  status?: string;
  limit?: number;
}) {
  pruneExpiredLogs();
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filters.search) {
    clauses.push(`(sql_text LIKE ? OR connection_name LIKE ? OR database_name LIKE ?)`);
    const like = `%${filters.search}%`;
    params.push(like, like, like);
  }
  if (filters.ip) {
    clauses.push(`source_ip LIKE ?`);
    params.push(`%${filters.ip}%`);
  }
  if (filters.status && filters.status !== 'ALL') {
    clauses.push(`status = ?`);
    params.push(filters.status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(500, Math.max(1, filters.limit ?? 100));
  return auditDb
    .prepare(`SELECT * FROM audit_logs ${where} ORDER BY id DESC LIMIT ?`)
    .all(...params, limit);
}
