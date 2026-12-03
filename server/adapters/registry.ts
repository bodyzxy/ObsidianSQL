import type { DbAdapter, DbEngine } from './types.ts';
import { sqliteAdapter } from './sqliteAdapter.ts';
import { mysqlAdapter } from './mysqlAdapter.ts';
import { pgAdapter } from './pgAdapter.ts';
import { mssqlAdapter, oracleAdapter, clickhouseAdapter, redisAdapter, mongoAdapter } from './otherAdapters.ts';

const ADAPTERS: Record<DbEngine, DbAdapter> = {
  sqlite: sqliteAdapter,
  mysql: mysqlAdapter,
  mariadb: mysqlAdapter,
  tidb: mysqlAdapter,
  postgresql: pgAdapter,
  cockroachdb: pgAdapter,
  mssql: mssqlAdapter,
  oracle: oracleAdapter,
  clickhouse: clickhouseAdapter,
  redis: redisAdapter,
  mongodb: mongoAdapter,
};

export function getAdapter(engine: DbEngine): DbAdapter {
  return ADAPTERS[engine];
}
