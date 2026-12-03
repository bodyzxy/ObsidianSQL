import sql from 'mssql';
import oracledb from 'oracledb';
import { createClient as createClickHouse } from '@clickhouse/client';
import Redis from 'ioredis';
import { MongoClient } from 'mongodb';
import type {
  ColumnAlterSpec,
  ColumnSchema,
  ConnectionConfig,
  DbAdapter,
  IndexInfo,
  QueryResult,
  TableInfo,
} from './types.ts';

export const mssqlAdapter: DbAdapter = {
  async testConnection(config) {
    const pool = await sql.connect({
      server: config.host || '127.0.0.1',
      port: config.port || 1433,
      user: config.username || 'sa',
      password: config.password || '',
      database: config.database || 'master',
      options: { encrypt: Boolean(config.ssl), trustServerCertificate: true },
    });
    const res = await pool.request().query('SELECT @@VERSION AS v');
    await pool.close();
    return { ok: true, version: String(res.recordset[0]?.v ?? 'SQL Server').split('\n')[0] };
  },
  async listTables(config): Promise<TableInfo[]> {
    const pool = await sql.connect({
      server: config.host || '127.0.0.1',
      port: config.port || 1433,
      user: config.username || 'sa',
      password: config.password || '',
      database: config.database || 'master',
      options: { encrypt: Boolean(config.ssl), trustServerCertificate: true },
    });
    const res = await pool.request().query(`SELECT TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_NAME`);
    await pool.close();
    return res.recordset.map((r: Record<string, string>) => ({ name: r.TABLE_NAME, type: r.TABLE_TYPE === 'VIEW' ? 'view' : 'table' }));
  },
  async getTableColumns(config, table): Promise<ColumnSchema[]> {
    const pool = await sql.connect({
      server: config.host || '127.0.0.1',
      port: config.port || 1433,
      user: config.username || 'sa',
      password: config.password || '',
      database: config.database || 'master',
      options: { encrypt: Boolean(config.ssl), trustServerCertificate: true },
    });
    const res = await pool
      .request()
      .input('t', sql.VarChar, table)
      .query(`SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = @t`);
    await pool.close();
    return res.recordset.map((r: Record<string, string | null>) => ({
      name: r.COLUMN_NAME ?? '',
      type: r.DATA_TYPE ?? '',
      nullable: r.IS_NULLABLE === 'YES',
      defaultValue: r.COLUMN_DEFAULT,
      isPrimaryKey: false,
    }));
  },
  async getTableIndexes(): Promise<IndexInfo[]> {
    return [];
  },
  buildAlterColumnSql(_config, table, spec: ColumnAlterSpec): string {
    return `ALTER TABLE [${table}] ALTER COLUMN [${spec.columnName}] ${spec.newType || 'NVARCHAR(255)'} ${spec.nullable ? 'NULL' : 'NOT NULL'};`;
  },
  async executeQuery(config, query): Promise<QueryResult> {
    const start = performance.now();
    const pool = await sql.connect({
      server: config.host || '127.0.0.1',
      port: config.port || 1433,
      user: config.username || 'sa',
      password: config.password || '',
      database: config.database || 'master',
      options: { encrypt: Boolean(config.ssl), trustServerCertificate: true },
    });
    const res = await pool.request().query(query);
    await pool.close();
    const rows = (res.recordset ?? []) as Record<string, unknown>[];
    return {
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
      affectedRows: res.rowsAffected?.[0],
      durationMs: Math.round(performance.now() - start),
    };
  },
};

export const oracleAdapter: DbAdapter = {
  async testConnection(config) {
    const conn = await oracledb.getConnection({
      user: config.username,
      password: config.password,
      connectString: `${config.host || '127.0.0.1'}:${config.port || 1521}/${config.database || 'ORCL'}`,
    });
    const res = await conn.execute(`SELECT banner FROM v$version WHERE ROWNUM = 1`);
    await conn.close();
    return { ok: true, version: String((res.rows?.[0] as unknown[])?.[0] ?? 'Oracle') };
  },
  async listTables(config) {
    const conn = await oracledb.getConnection({
      user: config.username,
      password: config.password,
      connectString: `${config.host || '127.0.0.1'}:${config.port || 1521}/${config.database || 'ORCL'}`,
    });
    const res = await conn.execute(`SELECT table_name FROM user_tables ORDER BY table_name`);
    await conn.close();
    return (res.rows ?? []).map((r: unknown) => ({ name: String((r as unknown[])[0]), type: 'table' as const }));
  },
  async getTableColumns(config, table) {
    const conn = await oracledb.getConnection({
      user: config.username,
      password: config.password,
      connectString: `${config.host || '127.0.0.1'}:${config.port || 1521}/${config.database || 'ORCL'}`,
    });
    const res = await conn.execute(
      `SELECT column_name, data_type, nullable, data_default FROM user_tab_columns WHERE table_name = :t ORDER BY column_id`,
      [table.toUpperCase()]
    );
    await conn.close();
    return (res.rows ?? []).map((r: unknown) => {
      const row = r as unknown[];
      return {
        name: String(row[0]),
        type: String(row[1]),
        nullable: row[2] === 'Y',
        defaultValue: row[3] ? String(row[3]).trim() : null,
        isPrimaryKey: false,
      };
    });
  },
  async getTableIndexes() {
    return [];
  },
  buildAlterColumnSql(_config, table, spec) {
    const def = spec.defaultValue !== undefined ? ` DEFAULT ${spec.defaultValue ?? 'NULL'}` : '';
    return `ALTER TABLE "${table}" MODIFY ("${spec.columnName}" ${spec.newType || 'VARCHAR2(255)'}${def});`;
  },
  async executeQuery(config, query) {
    const start = performance.now();
    const conn = await oracledb.getConnection({
      user: config.username,
      password: config.password,
      connectString: `${config.host || '127.0.0.1'}:${config.port || 1521}/${config.database || 'ORCL'}`,
    });
    const res = await conn.execute(query, [], { outFormat: oracledb.OUT_FORMAT_OBJECT, autoCommit: true });
    await conn.close();
    const rows = (res.rows ?? []) as Record<string, unknown>[];
    return {
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
      affectedRows: res.rowsAffected,
      durationMs: Math.round(performance.now() - start),
    };
  },
};

export const clickhouseAdapter: DbAdapter = {
  async testConnection(config) {
    const client = createClickHouse({
      url: `http://${config.host || '127.0.0.1'}:${config.port || 8123}`,
      username: config.username || 'default',
      password: config.password || '',
      database: config.database || 'default',
    });
    const rs = await client.query({ query: 'SELECT version() AS v', format: 'JSONEachRow' });
    const rows = await rs.json<{ v: string }>();
    await client.close();
    return { ok: true, version: `ClickHouse ${rows[0]?.v ?? ''}` };
  },
  async listTables(config) {
    const client = createClickHouse({
      url: `http://${config.host || '127.0.0.1'}:${config.port || 8123}`,
      username: config.username || 'default',
      password: config.password || '',
      database: config.database || 'default',
    });
    const rs = await client.query({ query: 'SHOW TABLES', format: 'JSONEachRow' });
    const rows = await rs.json<{ name: string }>();
    await client.close();
    return rows.map((r) => ({ name: r.name, type: 'table' as const }));
  },
  async getTableColumns(config, table) {
    const client = createClickHouse({
      url: `http://${config.host || '127.0.0.1'}:${config.port || 8123}`,
      username: config.username || 'default',
      password: config.password || '',
      database: config.database || 'default',
    });
    const rs = await client.query({ query: `DESCRIBE TABLE \`${table}\``, format: 'JSONEachRow' });
    const rows = await rs.json<{ name: string; type: string; default_expression: string }>();
    await client.close();
    return rows.map((r) => ({
      name: r.name,
      type: r.type,
      nullable: r.type.startsWith('Nullable'),
      defaultValue: r.default_expression || null,
      isPrimaryKey: false,
    }));
  },
  async getTableIndexes() {
    return [];
  },
  buildAlterColumnSql(_config, table, spec) {
    const def = spec.defaultValue ? ` DEFAULT '${spec.defaultValue}'` : '';
    return `ALTER TABLE \`${table}\` MODIFY COLUMN \`${spec.columnName}\` ${spec.newType || 'String'}${def};`;
  },
  async executeQuery(config, query) {
    const start = performance.now();
    const client = createClickHouse({
      url: `http://${config.host || '127.0.0.1'}:${config.port || 8123}`,
      username: config.username || 'default',
      password: config.password || '',
      database: config.database || 'default',
    });
    const rs = await client.query({ query, format: 'JSONEachRow' });
    const rows = await rs.json<Record<string, unknown>>();
    await client.close();
    return { columns: rows[0] ? Object.keys(rows[0]) : [], rows, durationMs: Math.round(performance.now() - start) };
  },
};

export const redisAdapter: DbAdapter = {
  async testConnection(config) {
    const redis = new Redis({ host: config.host || '127.0.0.1', port: config.port || 6379, password: config.password });
    const pong = await redis.ping();
    redis.disconnect();
    return { ok: pong === 'PONG', version: 'Redis' };
  },
  async listTables(config) {
    const redis = new Redis({ host: config.host || '127.0.0.1', port: config.port || 6379, password: config.password });
    const keys = await redis.keys('*');
    redis.disconnect();
    return keys.slice(0, 100).map((k) => ({ name: k, type: 'keyspace' as const }));
  },
  async getTableColumns() {
    return [{ name: 'value', type: 'string', nullable: true, defaultValue: null, isPrimaryKey: false }];
  },
  async getTableIndexes() {
    return [];
  },
  buildAlterColumnSql() {
    return '-- Redis is schema-less; use SET <key> <value>';
  },
  async executeQuery(config, cmd) {
    const start = performance.now();
    const redis = new Redis({ host: config.host || '127.0.0.1', port: config.port || 6379, password: config.password });
    const parts = cmd.trim().split(/\s+/);
    const res = await redis.call(parts[0], ...parts.slice(1));
    redis.disconnect();
    return {
      columns: ['result'],
      rows: [{ result: typeof res === 'object' ? JSON.stringify(res) : String(res ?? '') }],
      durationMs: Math.round(performance.now() - start),
    };
  },
};

export const mongoAdapter: DbAdapter = {
  async testConnection(config) {
    const uri = `mongodb://${config.username ? `${config.username}:${config.password}@` : ''}${config.host || '127.0.0.1'}:${config.port || 27017}`;
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    await client.db(config.database || 'admin').command({ ping: 1 });
    await client.close();
    return { ok: true, version: 'MongoDB' };
  },
  async listTables(config) {
    const uri = `mongodb://${config.username ? `${config.username}:${config.password}@` : ''}${config.host || '127.0.0.1'}:${config.port || 27017}`;
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const cols = await client.db(config.database || 'test').listCollections().toArray();
    await client.close();
    return cols.map((c) => ({ name: c.name, type: 'collection' as const }));
  },
  async getTableColumns() {
    return [{ name: '_id', type: 'ObjectId', nullable: false, defaultValue: null, isPrimaryKey: true }];
  },
  async getTableIndexes() {
    return [];
  },
  buildAlterColumnSql() {
    return '-- MongoDB is schema-less';
  },
  async executeQuery(config, jsonCmd) {
    const start = performance.now();
    const uri = `mongodb://${config.username ? `${config.username}:${config.password}@` : ''}${config.host || '127.0.0.1'}:${config.port || 27017}`;
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const parsed = JSON.parse(jsonCmd) as { collection: string; filter?: Record<string, unknown>; limit?: number };
    const docs = await client
      .db(config.database || 'test')
      .collection(parsed.collection)
      .find(parsed.filter ?? {})
      .limit(parsed.limit ?? 50)
      .toArray();
    await client.close();
    return {
      columns: docs[0] ? Object.keys(docs[0]) : [],
      rows: docs as Record<string, unknown>[],
      durationMs: Math.round(performance.now() - start),
    };
  },
};
