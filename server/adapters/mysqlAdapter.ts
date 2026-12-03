import mysql from 'mysql2/promise';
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

async function withMysql<T>(config: ConnectionConfig, fn: (conn: mysql.Connection) => Promise<T>): Promise<T> {
  const conn = await mysql.createConnection({
    host: config.host || '127.0.0.1',
    port: config.port || 3306,
    user: config.username || 'root',
    password: config.password || '',
    database: config.database || undefined,
    ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
    multipleStatements: true,
    connectTimeout: 8000,
  });
  try {
    return await fn(conn);
  } finally {
    await conn.end();
  }
}

export const mysqlAdapter: DbAdapter = {
  async testConnection(config) {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query('SELECT VERSION() AS v');
      const v = (rows as { v: string }[])[0]?.v ?? 'MySQL';
      return { ok: true, version: v };
    });
  },

  async listTables(config): Promise<TableInfo[]> {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query(
        `SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME`
      );
      return (rows as { name: string; type: string }[]).map((r) => ({
        name: r.name,
        type: r.type === 'VIEW' ? 'view' : 'table',
      }));
    });
  },

  async getTableColumns(config, table): Promise<ColumnSchema[]> {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query(
        `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY, COLUMN_COMMENT, EXTRA
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
         ORDER BY ORDINAL_POSITION`,
        [table]
      );
      return (rows as Record<string, string | null>[]).map((r) => ({
        name: r.COLUMN_NAME ?? '',
        type: r.COLUMN_TYPE ?? 'varchar(255)',
        nullable: r.IS_NULLABLE === 'YES',
        defaultValue: r.COLUMN_DEFAULT,
        isPrimaryKey: r.COLUMN_KEY === 'PRI',
        comment: r.COLUMN_COMMENT ?? undefined,
        extra: r.EXTRA ?? undefined,
      }));
    });
  },

  async getTableIndexes(config, table): Promise<IndexInfo[]> {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query(`SHOW INDEX FROM \`${table.replace(/`/g, '``')}\``);
      const map = new Map<string, IndexInfo>();
      for (const r of rows as Record<string, unknown>[]) {
        const keyName = String(r.Key_name);
        const existing = map.get(keyName) ?? {
          name: keyName,
          columns: [],
          unique: Number(r.Non_unique) === 0,
          primary: keyName === 'PRIMARY',
        };
        existing.columns.push(String(r.Column_name));
        map.set(keyName, existing);
      }
      return Array.from(map.values());
    });
  },

  async getTableForeignKeys(config, table): Promise<ForeignKeyInfo[]> {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query(
        `SELECT CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
         FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
        [table]
      );
      return (rows as Record<string, string>[]).map((r) => ({
        name: r.CONSTRAINT_NAME,
        column: r.COLUMN_NAME,
        refTable: r.REFERENCED_TABLE_NAME,
        refColumn: r.REFERENCED_COLUMN_NAME,
      }));
    });
  },

  async getTableDdl(config, table): Promise<string> {
    return withMysql(config, async (conn) => {
      const [rows] = await conn.query(`SHOW CREATE TABLE \`${table.replace(/`/g, '``')}\``);
      const first = (rows as Record<string, string>[])[0];
      return first?.['Create Table'] ? `${first['Create Table']};` : '';
    });
  },

  buildAddColumnSql(_config, table, spec: AddColumnSpec): string {
    const t = `\`${table.replace(/`/g, '``')}\``;
    const c = `\`${spec.name.replace(/`/g, '``')}\``;
    const nullable = spec.nullable ? 'NULL' : 'NOT NULL';
    const def = spec.defaultValue ? ` DEFAULT '${spec.defaultValue.replace(/'/g, "''")}'` : '';
    return `ALTER TABLE ${t} ADD COLUMN ${c} ${spec.type || 'VARCHAR(255)'} ${nullable}${def};`;
  },

  buildDropColumnSql(_config, table, columnName: string): string {
    return `ALTER TABLE \`${table.replace(/`/g, '``')}\` DROP COLUMN \`${columnName.replace(/`/g, '``')}\`;`;
  },

  buildCreateIndexSql(_config, table, spec: CreateIndexSpec): string {
    const uniq = spec.unique ? 'UNIQUE ' : '';
    const cols = spec.columns.map((c) => `\`${c.replace(/`/g, '``')}\``).join(', ');
    return `CREATE ${uniq}INDEX \`${spec.name.replace(/`/g, '``')}\` ON \`${table.replace(/`/g, '``')}\` (${cols});`;
  },

  buildDropIndexSql(_config, table, indexName: string): string {
    return `DROP INDEX \`${indexName.replace(/`/g, '``')}\` ON \`${table.replace(/`/g, '``')}\`;`;
  },

  buildAlterColumnSql(_config, table, spec: ColumnAlterSpec): string {
    const t = `\`${table.replace(/`/g, '``')}\``;
    const c = `\`${spec.columnName.replace(/`/g, '``')}\``;
    if (spec.newName && spec.newName !== spec.columnName) {
      return `ALTER TABLE ${t} RENAME COLUMN ${c} TO \`${spec.newName.replace(/`/g, '``')}\`;`;
    }
    const type = spec.newType || 'VARCHAR(255)';
    const nullable = spec.nullable ? 'NULL' : 'NOT NULL';
    const defClause =
      spec.defaultValue === null
        ? ''
        : spec.defaultValue !== undefined
          ? ` DEFAULT ${spec.defaultValue === 'CURRENT_TIMESTAMP' ? 'CURRENT_TIMESTAMP' : `'${spec.defaultValue.replace(/'/g, "''")}'`}`
          : '';
    return `ALTER TABLE ${t} MODIFY COLUMN ${c} ${type} ${nullable}${defClause};`;
  },

  async executeQuery(config, sql): Promise<QueryResult> {
    const start = performance.now();
    return withMysql(config, async (conn) => {
      const [result, fields] = await conn.query(sql);
      const durationMs = Math.round(performance.now() - start);
      if (Array.isArray(result)) {
        const rows = result as Record<string, unknown>[];
        const columns = fields ? fields.map((f) => f.name) : rows[0] ? Object.keys(rows[0]) : [];
        return { columns, rows, durationMs };
      }
      const header = result as mysql.ResultSetHeader;
      return { columns: [], rows: [], affectedRows: header.affectedRows, durationMs };
    });
  },
};
