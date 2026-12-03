import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { getAdapter } from './adapters/registry.ts';
import type {
  AddColumnSpec,
  ColumnAlterSpec,
  ConnectionConfig,
  CreateIndexSpec,
} from './adapters/types.ts';
import {
  getRetentionDays,
  queryAuditLogs,
  recordAuditLog,
  resolveClientIp,
  setRetentionDays,
} from './audit.ts';
import { getConnectionById, loadConnections, saveConnections } from './connections.ts';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Connections CRUD & Test
app.get('/api/connections', (_req, res) => {
  res.json(loadConnections());
});

app.post('/api/connections', (req, res) => {
  const body = req.body as ConnectionConfig;
  const list = loadConnections();
  const id = body.id || `${body.engine}-${Date.now()}`;
  const entry = { ...body, id };
  const idx = list.findIndex((c) => c.id === id);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  saveConnections(list);
  res.json(entry);
});

app.delete('/api/connections/:id', (req, res) => {
  const list = loadConnections().filter((c) => c.id !== req.params.id);
  saveConnections(list);
  res.json({ ok: true });
});

app.post('/api/connections/test', async (req, res) => {
  const config = req.body as ConnectionConfig;
  try {
    const adapter = getAdapter(config.engine);
    const result = await adapter.testConnection(config);
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, message: (err as Error).message });
  }
});

// Schema & Table Inspection
app.get('/api/db/:connId/tables', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  try {
    const tables = await getAdapter(conn.engine).listTables(conn);
    res.json(tables);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/db/:connId/tables/:table/schema', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  try {
    const adapter = getAdapter(conn.engine);
    const [columns, indexes, foreignKeys, ddl] = await Promise.all([
      adapter.getTableColumns(conn, req.params.table),
      adapter.getTableIndexes(conn, req.params.table),
      adapter.getTableForeignKeys ? adapter.getTableForeignKeys(conn, req.params.table) : Promise.resolve([]),
      adapter.getTableDdl ? adapter.getTableDdl(conn, req.params.table) : Promise.resolve(''),
    ]);
    res.json({ columns, indexes, foreignKeys, ddl });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/db/:connId/erd', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  try {
    const adapter = getAdapter(conn.engine);
    const tables = await adapter.listTables(conn);
    const nodes = await Promise.all(
      tables.slice(0, 30).map(async (t) => ({
        name: t.name,
        columns: await adapter.getTableColumns(conn, t.name),
        foreignKeys: adapter.getTableForeignKeys ? await adapter.getTableForeignKeys(conn, t.name) : [],
      }))
    );
    res.json({ nodes });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

async function runDdlAndAudit(
  req: express.Request,
  conn: ConnectionConfig,
  sqlText: string,
  actionType: 'SCHEMA_ALTER' | 'DDL' = 'SCHEMA_ALTER'
) {
  const adapter = getAdapter(conn.engine);
  const { ip, host } = resolveClientIp(req);
  const result = await adapter.executeQuery(conn, sqlText);
  recordAuditLog({
    sourceIp: ip,
    machineHost: host,
    connectionId: conn.id,
    connectionName: conn.name,
    engine: conn.engine,
    databaseName: conn.database,
    actionType,
    sqlText,
    status: 'APPLIED',
    durationMs: result.durationMs,
    affectedRows: result.affectedRows ?? 0,
  });
  return result;
}

app.post('/api/db/:connId/tables/:table/columns/add', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const adapter = getAdapter(conn.engine);
  if (!adapter.buildAddColumnSql) return res.status(400).json({ error: 'Engine does not support Add Column' });
  try {
    const sqlText = adapter.buildAddColumnSql(conn, req.params.table, req.body as AddColumnSpec);
    await runDdlAndAudit(req, conn, sqlText);
    res.json({ ok: true, sql: sqlText });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/db/:connId/tables/:table/columns/:col', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const adapter = getAdapter(conn.engine);
  if (!adapter.buildDropColumnSql) return res.status(400).json({ error: 'Engine does not support Drop Column' });
  try {
    const sqlText = adapter.buildDropColumnSql(conn, req.params.table, req.params.col);
    await runDdlAndAudit(req, conn, sqlText);
    res.json({ ok: true, sql: sqlText });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/db/:connId/tables/:table/indexes', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const adapter = getAdapter(conn.engine);
  if (!adapter.buildCreateIndexSql) return res.status(400).json({ error: 'Engine does not support Create Index' });
  try {
    const sqlText = adapter.buildCreateIndexSql(conn, req.params.table, req.body as CreateIndexSpec);
    await runDdlAndAudit(req, conn, sqlText, 'DDL');
    res.json({ ok: true, sql: sqlText });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/db/:connId/tables/:table/indexes/:idx', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const adapter = getAdapter(conn.engine);
  if (!adapter.buildDropIndexSql) return res.status(400).json({ error: 'Engine does not support Drop Index' });
  try {
    const sqlText = adapter.buildDropIndexSql(conn, req.params.table, req.params.idx);
    await runDdlAndAudit(req, conn, sqlText, 'DDL');
    res.json({ ok: true, sql: sqlText });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/db/:connId/tables/:table/import', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const { rows, sql } = req.body as { rows?: Record<string, unknown>[]; sql?: string };
  try {
    let sqlText = sql || '';
    if (!sqlText && Array.isArray(rows) && rows.length > 0) {
      const cols = Object.keys(rows[0]);
      const stmts = rows.map((r) => {
        const vals = cols
          .map((c) => {
            const v = r[c];
            if (v === null || v === undefined || v === '') return 'NULL';
            if (typeof v === 'number') return String(v);
            return `'${String(v).replace(/'/g, "''")}'`;
          })
          .join(', ');
        return `INSERT INTO ${req.params.table} (${cols.join(', ')}) VALUES (${vals});`;
      });
      sqlText = stmts.join('\n');
    }
    if (!sqlText.trim()) return res.status(400).json({ error: '没有可导入的数据或 SQL' });
    const result = await runDdlAndAudit(req, conn, sqlText, 'DDL');
    res.json({ ok: true, count: rows?.length ?? 1, durationMs: result.durationMs });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Alter Column (Preview or Apply + Audit Log)
app.post('/api/db/:connId/tables/:table/alter', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const { spec, previewOnly } = req.body as { spec: ColumnAlterSpec; previewOnly?: boolean };
  const adapter = getAdapter(conn.engine);

  try {
    const sqlText = adapter.buildAlterColumnSql(conn, req.params.table, spec);
    if (previewOnly) return res.json({ sql: sqlText });

    const result = await adapter.executeQuery(conn, sqlText);
    const { ip, host } = resolveClientIp(req);
    recordAuditLog({
      sourceIp: ip,
      machineHost: host,
      connectionId: conn.id,
      connectionName: conn.name,
      engine: conn.engine,
      databaseName: conn.database,
      actionType: 'SCHEMA_ALTER',
      sqlText,
      status: 'APPLIED',
      durationMs: result.durationMs,
      affectedRows: result.affectedRows ?? 0,
    });
    res.json({ ok: true, sql: sqlText, result });
  } catch (err) {
    const { ip, host } = resolveClientIp(req);
    recordAuditLog({
      sourceIp: ip,
      machineHost: host,
      connectionId: conn.id,
      connectionName: conn.name,
      engine: conn.engine,
      databaseName: conn.database,
      actionType: 'SCHEMA_ALTER',
      sqlText: `-- Failed ALTER on ${req.params.table}.${spec.columnName}`,
      status: 'ERROR',
      durationMs: 0,
      errorMessage: (err as Error).message,
    });
    res.status(400).json({ error: (err as Error).message });
  }
});

// Execute SQL Query (All statements recorded in Audit Log with Machine IP)
app.post('/api/db/:connId/query', async (req, res) => {
  const conn = getConnectionById(req.params.connId);
  if (!conn) return res.status(404).json({ error: 'Connection not found' });
  const { sql, actionType = 'QUERY' } = req.body as {
    sql: string;
    actionType?: 'QUERY' | 'SCHEMA_ALTER' | 'DATA_EDIT' | 'DDL';
  };
  const { ip, host } = resolveClientIp(req);

  try {
    const result = await getAdapter(conn.engine).executeQuery(conn, sql);
    recordAuditLog({
      sourceIp: ip,
      machineHost: host,
      connectionId: conn.id,
      connectionName: conn.name,
      engine: conn.engine,
      databaseName: conn.database,
      actionType,
      sqlText: sql,
      status: 'SUCCESS',
      durationMs: result.durationMs,
      affectedRows: result.affectedRows ?? result.rows.length,
    });
    res.json(result);
  } catch (err) {
    recordAuditLog({
      sourceIp: ip,
      machineHost: host,
      connectionId: conn.id,
      connectionName: conn.name,
      engine: conn.engine,
      databaseName: conn.database,
      actionType,
      sqlText: sql,
      status: 'ERROR',
      durationMs: 0,
      errorMessage: (err as Error).message,
    });
    res.status(400).json({ error: (err as Error).message });
  }
});

// Audit Logs & Retention Settings
app.get('/api/audit/logs', (req, res) => {
  const logs = queryAuditLogs({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    ip: typeof req.query.ip === 'string' ? req.query.ip : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    limit: req.query.limit ? Number(req.query.limit) : 150,
  });
  res.json({ logs, retentionDays: getRetentionDays() });
});

app.put('/api/audit/retention', (req, res) => {
  const { days } = req.body as { days: number };
  const updated = setRetentionDays(Number(days));
  res.json({ retentionDays: updated });
});

export function startServer(port = Number(process.env.PORT || 3456)): Promise<number> {
  if (process.env.NODE_ENV === 'production' || process.env.OBSIDIAN_ELECTRON === '1') {
    const distDir = process.env.OBSIDIAN_DIST_DIR || path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  return new Promise((resolve) => {
    const server = app.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`ObsidianSQL API running at http://127.0.0.1:${actualPort}`);
      resolve(actualPort);
    });
  });
}

if (process.env.OBSIDIAN_ELECTRON !== '1') {
  startServer();
}
