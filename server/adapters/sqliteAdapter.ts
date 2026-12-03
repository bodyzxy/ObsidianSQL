import { DatabaseSync } from 'node:sqlite';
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

function openSqlite(config: ConnectionConfig): DatabaseSync {
  if (!config.filePath) throw new Error('SQLite filePath is required');
  return new DatabaseSync(config.filePath);
}

function quoteId(id: string): string {
  return `"${id.replace(/"/g, '""')}"`;
}

function formatDefaultLiteral(val: string | null | undefined): string {
  if (val === null || val === undefined || val === '') return 'NULL';
  const upper = val.trim().toUpperCase();
  if (upper === 'CURRENT_TIMESTAMP' || upper === 'NULL' || /^-?\d+(\.\d+)?$/.test(val.trim())) {
    return val.trim();
  }
  if (val.startsWith("'") && val.endsWith("'")) return val;
  return `'${val.replace(/'/g, "''")}'`;
}

export const sqliteAdapter: DbAdapter = {
  async testConnection(config) {
    const db = openSqlite(config);
    try {
      const row = db.prepare('SELECT sqlite_version() AS v').get() as { v: string };
      return { ok: true, version: `SQLite ${row.v}` };
    } finally {
      db.close();
    }
  },

  async listTables(config): Promise<TableInfo[]> {
    const db = openSqlite(config);
    try {
      const rows = db
        .prepare(
          `SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name`
        )
        .all() as { name: string; type: 'table' | 'view' }[];
      return rows.map((r) => ({ name: r.name, type: r.type }));
    } finally {
      db.close();
    }
  },

  async getTableColumns(config, table): Promise<ColumnSchema[]> {
    const db = openSqlite(config);
    try {
      const rows = db.prepare(`PRAGMA table_info(${quoteId(table)})`).all() as {
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
      }[];
      return rows.map((r) => ({
        name: r.name,
        type: r.type || 'TEXT',
        nullable: r.notnull === 0,
        defaultValue: r.dflt_value,
        isPrimaryKey: r.pk > 0,
      }));
    } finally {
      db.close();
    }
  },

  async getTableIndexes(config, table): Promise<IndexInfo[]> {
    const db = openSqlite(config);
    try {
      const list = db.prepare(`PRAGMA index_list(${quoteId(table)})`).all() as {
        name: string;
        unique: number;
        origin: string;
      }[];
      return list.map((idx) => {
        const cols = db.prepare(`PRAGMA index_info(${quoteId(idx.name)})`).all() as { name: string }[];
        return {
          name: idx.name,
          columns: cols.map((c) => c.name),
          unique: idx.unique === 1,
          primary: idx.origin === 'pk',
        };
      });
    } finally {
      db.close();
    }
  },

  async getTableForeignKeys(config, table): Promise<ForeignKeyInfo[]> {
    const db = openSqlite(config);
    try {
      const rows = db.prepare(`PRAGMA foreign_key_list(${quoteId(table)})`).all() as {
        table: string;
        from: string;
        to: string;
        on_update: string;
        on_delete: string;
      }[];
      return rows.map((r) => ({
        name: `fk_${table}_${r.from}`,
        column: r.from,
        refTable: r.table,
        refColumn: r.to,
        onDelete: r.on_delete,
        onUpdate: r.on_update,
      }));
    } finally {
      db.close();
    }
  },

  async getTableDdl(config, table): Promise<string> {
    const db = openSqlite(config);
    try {
      const row = db
        .prepare(`SELECT sql FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?`)
        .get(table) as { sql?: string } | undefined;
      return row?.sql ? `${row.sql};` : '';
    } finally {
      db.close();
    }
  },

  buildAddColumnSql(_config, table, spec: AddColumnSpec): string {
    const parts = [`ALTER TABLE ${quoteId(table)} ADD COLUMN ${quoteId(spec.name)} ${spec.type || 'TEXT'}`];
    if (!spec.nullable) parts.push('NOT NULL');
    if (spec.defaultValue !== undefined && spec.defaultValue !== null && spec.defaultValue !== '') {
      parts.push(`DEFAULT ${formatDefaultLiteral(spec.defaultValue)}`);
    } else if (!spec.nullable) {
      parts.push(`DEFAULT ''`);
    }
    return `${parts.join(' ')};`;
  },

  buildDropColumnSql(_config, table, columnName: string): string {
    return `ALTER TABLE ${quoteId(table)} DROP COLUMN ${quoteId(columnName)};`;
  },

  buildCreateIndexSql(_config, table, spec: CreateIndexSpec): string {
    const uniq = spec.unique ? 'UNIQUE ' : '';
    const cols = spec.columns.map(quoteId).join(', ');
    return `CREATE ${uniq}INDEX ${quoteId(spec.name)} ON ${quoteId(table)} (${cols});`;
  },

  buildDropIndexSql(_config, _table, indexName: string): string {
    return `DROP INDEX ${quoteId(indexName)};`;
  },

  buildAlterColumnSql(config, table, spec: ColumnAlterSpec): string {
    const db = openSqlite(config);
    try {
      const cols = db.prepare(`PRAGMA table_info(${quoteId(table)})`).all() as {
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
      }[];
      const target = cols.find((c) => c.name === spec.columnName);
      if (!target) throw new Error(`Column ${spec.columnName} not found`);

      const colDefs = cols.map((c) => {
        const isTarget = c.name === spec.columnName;
        const name = isTarget && spec.newName ? spec.newName : c.name;
        const type = isTarget && spec.newType ? spec.newType : c.type || 'TEXT';
        const notNull = isTarget && spec.nullable !== undefined ? !spec.nullable : c.notnull === 1;
        const def = isTarget && spec.defaultValue !== undefined ? spec.defaultValue : c.dflt_value;
        const parts = [quoteId(name), type];
        if (c.pk > 0) parts.push('PRIMARY KEY');
        if (notNull) parts.push('NOT NULL');
        if (def !== null && def !== undefined && def !== '') {
          parts.push(`DEFAULT ${formatDefaultLiteral(def)}`);
        }
        return parts.join(' ');
      });

      const oldColNames = cols.map((c) => quoteId(c.name)).join(', ');
      const newColNames = cols
        .map((c) => quoteId(c.name === spec.columnName && spec.newName ? spec.newName : c.name))
        .join(', ');
      const tmp = `__tmp_${table}_${Date.now()}`;

      return [
        `PRAGMA foreign_keys=OFF;`,
        `BEGIN TRANSACTION;`,
        `CREATE TABLE ${quoteId(tmp)} (${colDefs.join(', ')});`,
        `INSERT INTO ${quoteId(tmp)} (${newColNames}) SELECT ${oldColNames} FROM ${quoteId(table)};`,
        `DROP TABLE ${quoteId(table)};`,
        `ALTER TABLE ${quoteId(tmp)} RENAME TO ${quoteId(table)};`,
        `COMMIT;`,
        `PRAGMA foreign_keys=ON;`,
      ].join('\n');
    } finally {
      db.close();
    }
  },

  async executeQuery(config, sql): Promise<QueryResult> {
    const start = performance.now();
    const db = openSqlite(config);
    try {
      const trimmed = sql.trim();
      const firstWord = trimmed.split(/\s+/)[0]?.toUpperCase() ?? '';
      const isRead = ['SELECT', 'PRAGMA', 'WITH', 'EXPLAIN'].includes(firstWord) && !trimmed.includes(';\n');
      if (isRead) {
        const rows = db.prepare(trimmed).all() as Record<string, unknown>[];
        const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
        return { columns, rows, durationMs: Math.round(performance.now() - start) };
      }
      db.exec(trimmed);
      return {
        columns: [],
        rows: [],
        affectedRows: 1,
        durationMs: Math.round(performance.now() - start),
        message: 'Statement executed successfully',
      };
    } finally {
      db.close();
    }
  },
};
