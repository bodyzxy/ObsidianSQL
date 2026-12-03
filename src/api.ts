import type {
  AuditLogEntry,
  ColumnSchema,
  ConnectionConfig,
  ErdNode,
  ForeignKeyInfo,
  IndexInfo,
  QueryResult,
  TableInfo,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || data.message || 'Request failed');
  return data as T;
}

export const api = {
  getConnections: () => request<ConnectionConfig[]>('/api/connections'),
  saveConnection: (cfg: ConnectionConfig) =>
    request<ConnectionConfig>('/api/connections', { method: 'POST', body: JSON.stringify(cfg) }),
  deleteConnection: (id: string) =>
    request<{ ok: boolean }>(`/api/connections/${id}`, { method: 'DELETE' }),
  testConnection: (cfg: ConnectionConfig) =>
    request<{ ok: boolean; version?: string; message?: string }>('/api/connections/test', {
      method: 'POST',
      body: JSON.stringify(cfg),
    }),

  listTables: (connId: string) => request<TableInfo[]>(`/api/db/${connId}/tables`),
  getTableSchema: (connId: string, table: string) =>
    request<{ columns: ColumnSchema[]; indexes: IndexInfo[]; foreignKeys: ForeignKeyInfo[]; ddl: string }>(
      `/api/db/${connId}/tables/${table}/schema`
    ),

  getErd: (connId: string) => request<{ nodes: ErdNode[] }>(`/api/db/${connId}/erd`),

  addColumn: (
    connId: string,
    table: string,
    spec: { name: string; type: string; nullable: boolean; defaultValue?: string | null }
  ) =>
    request<{ ok: boolean; sql: string }>(`/api/db/${connId}/tables/${table}/columns/add`, {
      method: 'POST',
      body: JSON.stringify(spec),
    }),

  dropColumn: (connId: string, table: string, col: string) =>
    request<{ ok: boolean; sql: string }>(`/api/db/${connId}/tables/${table}/columns/${encodeURIComponent(col)}`, {
      method: 'DELETE',
    }),

  createIndex: (connId: string, table: string, spec: { name: string; columns: string[]; unique: boolean }) =>
    request<{ ok: boolean; sql: string }>(`/api/db/${connId}/tables/${table}/indexes`, {
      method: 'POST',
      body: JSON.stringify(spec),
    }),

  dropIndex: (connId: string, table: string, idx: string) =>
    request<{ ok: boolean; sql: string }>(`/api/db/${connId}/tables/${table}/indexes/${encodeURIComponent(idx)}`, {
      method: 'DELETE',
    }),

  importTableData: (connId: string, table: string, payload: { rows?: Record<string, unknown>[]; sql?: string }) =>
    request<{ ok: boolean; count: number; durationMs: number }>(`/api/db/${connId}/tables/${table}/import`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  alterColumn: (
    connId: string,
    table: string,
    spec: {
      columnName: string;
      newName?: string;
      newType?: string;
      nullable?: boolean;
      defaultValue?: string | null;
    },
    previewOnly = false
  ) =>
    request<{ ok?: boolean; sql: string }>(`/api/db/${connId}/tables/${table}/alter`, {
      method: 'POST',
      body: JSON.stringify({ spec, previewOnly }),
    }),

  runQuery: (connId: string, sql: string, actionType: 'QUERY' | 'DATA_EDIT' | 'DDL' = 'QUERY') =>
    request<QueryResult>(`/api/db/${connId}/query`, {
      method: 'POST',
      body: JSON.stringify({ sql, actionType }),
    }),

  getAuditLogs: (params?: { search?: string; ip?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.ip) q.set('ip', params.ip);
    if (params?.status) q.set('status', params.status);
    return request<{ logs: AuditLogEntry[]; retentionDays: number }>(`/api/audit/logs?${q.toString()}`);
  },

  setRetentionDays: (days: number) =>
    request<{ retentionDays: number }>('/api/audit/retention', {
      method: 'PUT',
      body: JSON.stringify({ days }),
    }),
};
