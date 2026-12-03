export type DbEngine =
  | 'sqlite'
  | 'mysql'
  | 'mariadb'
  | 'tidb'
  | 'postgresql'
  | 'cockroachdb'
  | 'mssql'
  | 'oracle'
  | 'clickhouse'
  | 'redis'
  | 'mongodb';

export interface ConnectionConfig {
  id: string;
  name: string;
  engine: DbEngine;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  filePath?: string;
  ssl?: boolean;
  readOnly?: boolean;
  colorTag?: string;
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  comment?: string;
  extra?: string;
}

export interface IndexInfo {
  name: string;
  columns: string[];
  unique: boolean;
  primary: boolean;
}

export interface ForeignKeyInfo {
  name: string;
  column: string;
  refTable: string;
  refColumn: string;
  onDelete?: string;
  onUpdate?: string;
}

export interface TableInfo {
  name: string;
  schema?: string;
  type: 'table' | 'view' | 'collection' | 'keyspace';
  rowCount?: number;
}

export interface ColumnAlterSpec {
  columnName: string;
  newName?: string;
  newType?: string;
  nullable?: boolean;
  defaultValue?: string | null;
  comment?: string;
}

export interface AddColumnSpec {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue?: string | null;
}

export interface CreateIndexSpec {
  name: string;
  columns: string[];
  unique: boolean;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  affectedRows?: number;
  durationMs: number;
  message?: string;
}

export interface DbAdapter {
  testConnection(config: ConnectionConfig): Promise<{ ok: boolean; version?: string; message?: string }>;
  listTables(config: ConnectionConfig): Promise<TableInfo[]>;
  getTableColumns(config: ConnectionConfig, table: string): Promise<ColumnSchema[]>;
  getTableIndexes(config: ConnectionConfig, table: string): Promise<IndexInfo[]>;
  getTableForeignKeys?(config: ConnectionConfig, table: string): Promise<ForeignKeyInfo[]>;
  getTableDdl?(config: ConnectionConfig, table: string): Promise<string>;
  buildAlterColumnSql(config: ConnectionConfig, table: string, spec: ColumnAlterSpec): string;
  buildAddColumnSql?(config: ConnectionConfig, table: string, spec: AddColumnSpec): string;
  buildDropColumnSql?(config: ConnectionConfig, table: string, columnName: string): string;
  buildCreateIndexSql?(config: ConnectionConfig, table: string, spec: CreateIndexSpec): string;
  buildDropIndexSql?(config: ConnectionConfig, table: string, indexName: string): string;
  executeQuery(config: ConnectionConfig, sql: string): Promise<QueryResult>;
}
