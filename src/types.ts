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
  colorTag?: string;
}

export interface TableInfo {
  name: string;
  type: 'table' | 'view' | 'collection' | 'keyspace';
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  comment?: string;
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

export interface ErdNode {
  name: string;
  columns: ColumnSchema[];
  foreignKeys: ForeignKeyInfo[];
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  affectedRows?: number;
  durationMs: number;
  message?: string;
}

export interface AuditLogEntry {
  id: number;
  created_at: string;
  source_ip: string;
  machine_host: string;
  connection_id: string;
  connection_name: string;
  engine: string;
  database_name: string;
  action_type: 'QUERY' | 'SCHEMA_ALTER' | 'DATA_EDIT' | 'DDL';
  sql_text: string;
  status: 'SUCCESS' | 'ERROR' | 'APPLIED';
  duration_ms: number;
  affected_rows: number;
  error_message: string | null;
}

export type ViewTab = 'workspace' | 'schema' | 'audit' | 'connections';
