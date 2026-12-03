import pg from 'pg';
import type {
  AddColumnSpec,
  ColumnAlterSpec,
  ColumnSchema,
  ConnectionConfig,
  CreateIndexSpec,
  DbAdapter,
  ForeignKeyInfo,
  IndexInfo,
  QueryResult,
  TableInfo,
} from './types.ts';

async function withPg<T>(config: ConnectionConfig, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({
    host: config.host || '127.0.0.1',
    port: config.port || 5432,
    user: config.username || 'postgres',
    password: config.password || '',
    database: config.database || 'postgres',
    ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 8000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export const pgAdapter: DbAdapter = {
  async testConnection(config) {
    return withPg(config, async (client) => {
      const res = await client.query('SELECT version() AS v');
      return { ok: true, version: String(res.rows[0]?.v ?? 'PostgreSQL').split(' on ')[0] };
    });
  },

  async listTables(config): Promise<TableInfo[]> {
    return withPg(config, async (client) => {
      const res = await client.query(
        `SELECT table_name, table_type FROM information_schema.tables
         WHERE table_schema = 'public' ORDER BY table_name`
      );
      return res.rows.map((r) => ({
        name: String(r.table_name),
        type: r.table_type === 'VIEW' ? 'view' : 'table',
      }));
    });
  },

  async getTableColumns(config, table): Promise<ColumnSchema[]> {
    return withPg(config, async (client) => {
      const res = await client.query(
        `SELECT c.column_name, c.udt_name, c.is_nullable, c.column_default,
                EXISTS(
                  SELECT 1 FROM information_schema.table_constraints tc
                  JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
                  WHERE tc.table_schema = 'public' AND tc.table_name = c.table_name
                    AND tc.constraint_type = 'PRIMARY KEY' AND kcu.column_name = c.column_name
                ) AS is_pk
         FROM information_schema.columns c
         WHERE c.table_schema = 'public' AND c.table_name = $1
         ORDER BY c.ordinal_position`,
        [table]
      );
      return res.rows.map((r) => ({
        name: String(r.column_name),
        type: String(r.udt_name),
        nullable: r.is_nullable === 'YES',
        defaultValue: r.column_default ? String(r.column_default) : null,
        isPrimaryKey: Boolean(r.is_pk),
      }));
    });
  },

  async getTableIndexes(config, table): Promise<IndexInfo[]> {
    return withPg(config, async (client) => {
      const res = await client.query(
        `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = $1`,
        [table]
      );
      return res.rows.map((r) => {
        const def = String(r.indexdef || '');
        const match = def.match(/\(([^)]+)\)/);
        const cols = match ? match[1].split(',').map((s) => s.trim().replace(/^"|"$/g, '')) : [];
        return {
          name: String(r.indexname),
          columns: cols,
          unique: def.includes('UNIQUE'),
          primary: String(r.indexname).endsWith('_pkey'),
        };
      });
    });
  },

  async getTableForeignKeys(config, table): Promise<ForeignKeyInfo[]> {
    return withPg(config, async (client) => {
      const res = await client.query(
        `SELECT tc.constraint_name, kcu.column_name, ccu.table_name AS ref_table, ccu.column_name AS ref_column
         FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
         JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
         WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name = $1`,
        [table]
      );
      return res.rows.map((r) => ({
        name: String(r.constraint_name),
        column: String(r.column_name),
        refTable: String(r.ref_table),
        refColumn: String(r.ref_column),
      }));
    });
  },

  buildAddColumnSql(_config, table, spec: AddColumnSpec): string {
    const t = `"${table.replace(/"/g, '""')}"`;
    const c = `"${spec.name.replace(/"/g, '""')}"`;
    const nullable = spec.nullable ? '' : ' NOT NULL';
    const def = spec.defaultValue ? ` DEFAULT '${spec.defaultValue.replace(/'/g, "''")}'` : '';
    return `ALTER TABLE ${t} ADD COLUMN ${c} ${spec.type || 'VARCHAR(255)'}${nullable}${def};`;
  },

  buildDropColumnSql(_config, table, columnName: string): string {
    return `ALTER TABLE "${table.replace(/"/g, '""')}" DROP COLUMN "${columnName.replace(/"/g, '""')}";`;
  },

  buildCreateIndexSql(_config, table, spec: CreateIndexSpec): string {
    const uniq = spec.unique ? 'UNIQUE ' : '';
    const cols = spec.columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
    return `CREATE ${uniq}INDEX "${spec.name.replace(/"/g, '""')}" ON "${table.replace(/"/g, '""')}" (${cols});`;
  },

  buildDropIndexSql(_config, _table, indexName: string): string {
    return `DROP INDEX "${indexName.replace(/"/g, '""')}";`;
  },

  buildAlterColumnSql(_config, table, spec: ColumnAlterSpec): string {
    const t = `"${table.replace(/"/g, '""')}"`;
    const c = `"${spec.columnName.replace(/"/g, '""')}"`;
    const stmts: string[] = [];
    if (spec.newName && spec.newName !== spec.columnName) {
      stmts.push(`ALTER TABLE ${t} RENAME COLUMN ${c} TO "${spec.newName.replace(/"/g, '""')}";`);
    }
    if (spec.newType) {
      stmts.push(`ALTER TABLE ${t} ALTER COLUMN ${c} TYPE ${spec.newType};`);
    }
    if (spec.nullable !== undefined) {
      stmts.push(`ALTER TABLE ${t} ALTER COLUMN ${c} ${spec.nullable ? 'DROP NOT NULL' : 'SET NOT NULL'};`);
    }
    if (spec.defaultValue !== undefined) {
      if (spec.defaultValue === null || spec.defaultValue === '') {
        stmts.push(`ALTER TABLE ${t} ALTER COLUMN ${c} DROP DEFAULT;`);
      } else {
        const val =
          spec.defaultValue.toUpperCase() === 'CURRENT_TIMESTAMP' || /^-?\d+(\.\d+)?$/.test(spec.defaultValue)
            ? spec.defaultValue
            : `'${spec.defaultValue.replace(/'/g, "''")}'`;
        stmts.push(`ALTER TABLE ${t} ALTER COLUMN ${c} SET DEFAULT ${val};`);
      }
    }
    return stmts.join('\n');
  },

  async executeQuery(config, sql): Promise<QueryResult> {
    const start = performance.now();
    return withPg(config, async (client) => {
      const res = await client.query(sql);
      const durationMs = Math.round(performance.now() - start);
      const columns = res.fields ? res.fields.map((f) => f.name) : [];
      return {
        columns,
        rows: (res.rows ?? []) as Record<string, unknown>[],
        affectedRows: res.rowCount ?? undefined,
        durationMs,
      };
    });
  },
};
