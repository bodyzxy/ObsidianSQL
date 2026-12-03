import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { AuditLogView } from './components/AuditLogView';
import { ConnectionsView } from './components/ConnectionsView';
import { ImportModal } from './components/ImportModal';
import { LogInspectModal } from './components/LogInspectModal';
import { SchemaView } from './components/SchemaView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { WorkspaceView, type WorkspaceTabItem } from './components/WorkspaceView';
import type {
  AuditLogEntry,
  ColumnSchema,
  ConnectionConfig,
  ForeignKeyInfo,
  IndexInfo,
  TableInfo,
  ViewTab,
} from './types';
import { exportAsCsv } from './utils/exportData';

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('workspace');
  const [connections, setConnections] = useState<ConnectionConfig[]>([]);
  const [activeConnId, setActiveConnId] = useState<string>('');
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [tableColumnsMap, setTableColumnsMap] = useState<Record<string, ColumnSchema[]>>({});
  const [tableIndexesMap, setTableIndexesMap] = useState<Record<string, IndexInfo[]>>({});
  const [foreignKeys, setForeignKeys] = useState<ForeignKeyInfo[]>([]);
  const [tableDdl, setTableDdl] = useState<string>('');

  const [wsTabs, setWsTabs] = useState<WorkspaceTabItem[]>([]);
  const [activeWsTabId, setActiveWsTabId] = useState<string>('');
  const [isRunning, setIsRunning] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(7);
  const [inspectedLog, setInspectedLog] = useState<AuditLogEntry | null>(null);
  const [importTable, setImportTable] = useState<string | null>(null);

  const loadLogs = useCallback(async (filters?: { search?: string; ip?: string; status?: string }) => {
    const res = await api.getAuditLogs(filters);
    setLogs(res.logs);
    setRetentionDays(res.retentionDays);
  }, []);

  const loadConnections = useCallback(async () => {
    const list = await api.getConnections();
    setConnections(list);
    if (list.length === 0) {
      setActiveConnId('');
      setActiveTab('connections');
    } else if (!activeConnId) {
      setActiveConnId(list[0].id);
    }
  }, [activeConnId]);

  const loadSchemaForTable = useCallback(async (connId: string, table: string) => {
    if (!connId || !table) return;
    const res = await api.getTableSchema(connId, table);
    setTableColumnsMap((prev) => ({ ...prev, [table]: res.columns }));
    setTableIndexesMap((prev) => ({ ...prev, [table]: res.indexes }));
    setForeignKeys(res.foreignKeys);
    setTableDdl(res.ddl);
  }, []);

  const runWsTab = useCallback(
    async (tab: WorkspaceTabItem, connOverride?: string) => {
      const cid = connOverride || activeConnId;
      if (!cid) return;
      const sqlToRun =
        tab.kind === 'table' && tab.tableName
          ? `SELECT * FROM ${tab.tableName}${tab.whereClause?.trim() ? ` WHERE ${tab.whereClause.trim()}` : ''} LIMIT 200;`
          : tab.selectedSql?.trim() || tab.sql;
      if (!sqlToRun.trim()) return;

      setIsRunning(true);
      try {
        const res = await api.runQuery(cid, sqlToRun);
        setWsTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, result: res, error: null } : t)));
      } catch (err) {
        setWsTabs((prev) =>
          prev.map((t) => (t.id === tab.id ? { ...t, error: (err as Error).message } : t))
        );
      } finally {
        setIsRunning(false);
        loadLogs();
      }
    },
    [activeConnId, loadLogs]
  );

  const openTableDataTab = useCallback(
    (table: string, connOverride?: string) => {
      const cid = connOverride || activeConnId;
      setSelectedTable(table);
      loadSchemaForTable(cid, table);
      setActiveTab('workspace');
      const tabId = `table-${table}`;
      const existing = wsTabs.find((t) => t.id === tabId);
      if (existing) {
        setActiveWsTabId(tabId);
        runWsTab(existing, cid);
      } else {
        const newTab: WorkspaceTabItem = {
          id: tabId,
          kind: 'table',
          title: table,
          tableName: table,
          sql: '',
          whereClause: '',
          result: null,
          error: null,
        };
        setWsTabs((prev) => [...prev, newTab]);
        setActiveWsTabId(tabId);
        runWsTab(newTab, cid);
      }
    },
    [activeConnId, loadSchemaForTable, wsTabs, runWsTab]
  );

  const createScriptTab = useCallback((tableHint?: string) => {
    const id = `script-${Date.now()}`;
    const count = wsTabs.filter((t) => t.kind === 'script').length + 1;
    const newTab: WorkspaceTabItem = {
      id,
      kind: 'script',
      title: `SQL 脚本 ${count}`,
      tableName: tableHint || selectedTable,
      sql: tableHint
        ? `SELECT *\nFROM ${tableHint}\nLIMIT 100;`
        : `-- 在此编写 SQL 脚本，按 ⌘+Enter 执行\n`,
      result: null,
      error: null,
    };
    setWsTabs((prev) => [...prev, newTab]);
    setActiveWsTabId(id);
    setActiveTab('workspace');
  }, [wsTabs, selectedTable]);

  useEffect(() => {
    loadConnections();
    loadLogs();
  }, [loadConnections, loadLogs]);

  useEffect(() => {
    if (!activeConnId) return;
    api.listTables(activeConnId).then((list) => {
      setTables(list);
      if (list.length > 0) {
        const defaultTbl = list[0].name;
        setSelectedTable(defaultTbl);
        loadSchemaForTable(activeConnId, defaultTbl);
        setWsTabs((prev) => {
          if (prev.length > 0) return prev;
          const initTab: WorkspaceTabItem = {
            id: `table-${defaultTbl}`,
            kind: 'table',
            title: defaultTbl,
            tableName: defaultTbl,
            sql: '',
            whereClause: '',
            result: null,
            error: null,
          };
          setActiveWsTabId(initTab.id);
          runWsTab(initTab, activeConnId);
          return [initTab];
        });
      }
    });
  }, [activeConnId]);

  const currentWsTab = wsTabs.find((t) => t.id === activeWsTabId) || wsTabs[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && currentWsTab) {
        e.preventDefault();
        runWsTab(currentWsTab);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setDrawerOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentWsTab, runWsTab]);

  const activeConn = connections.find((c) => c.id === activeConnId);
  const targetTable = currentWsTab?.tableName || selectedTable;
  const currentColumns = tableColumnsMap[targetTable] ?? [];
  const currentIndexes = tableIndexesMap[targetTable] ?? [];

  const handleExportTable = async (table: string) => {
    const res = await api.runQuery(activeConnId, `SELECT * FROM ${table};`);
    exportAsCsv(table, res.columns, res.rows);
    loadLogs();
  };

  return (
    <div className="h-screen w-screen p-3 sm:p-4 flex flex-col gap-3 overflow-hidden">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activeConn={activeConn}
        onRunSql={() => currentWsTab && runWsTab(currentWsTab)}
        isRunning={isRunning}
        hasSelection={Boolean(currentWsTab?.kind === 'script' && currentWsTab?.selectedSql?.trim())}
      />

      <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
        {activeTab !== 'connections' && activeTab !== 'audit' && (
          <Sidebar
            connections={connections}
            activeConnId={activeConnId}
            onSelectConn={(id) => {
              setActiveConnId(id);
              setWsTabs([]);
            }}
            tables={tables}
            selectedTable={targetTable}
            onOpenTableData={(t) => openTableDataTab(t)}
            onNewScript={(t) => createScriptTab(t)}
            onDesignTable={(t) => {
              setSelectedTable(t);
              loadSchemaForTable(activeConnId, t);
              setActiveTab('schema');
            }}
            onImportTable={(t) => setImportTable(t)}
            onExportTable={handleExportTable}
            tableColumnsMap={tableColumnsMap}
            tableIndexesMap={tableIndexesMap}
            onInsertIdentifier={(id) => {
              if (currentWsTab?.kind === 'script') {
                setWsTabs((p) =>
                  p.map((t) => (t.id === currentWsTab.id ? { ...t, sql: `${t.sql}${id}` } : t))
                );
              }
            }}
          />
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex min-w-0 min-h-0"
          >
            {activeTab === 'workspace' && (
              <WorkspaceView
                connId={activeConnId}
                tabs={wsTabs}
                activeTabId={activeWsTabId}
                onSelectTab={(id) => {
                  setActiveWsTabId(id);
                  const found = wsTabs.find((t) => t.id === id);
                  if (found?.tableName) {
                    setSelectedTable(found.tableName);
                    loadSchemaForTable(activeConnId, found.tableName);
                  }
                }}
                onCloseTab={(id) => {
                  setWsTabs((prev) => {
                    const next = prev.filter((t) => t.id !== id);
                    if (activeWsTabId === id && next.length > 0) setActiveWsTabId(next[0].id);
                    return next;
                  });
                }}
                onNewScript={() => createScriptTab()}
                onUpdateTab={(id, patch) =>
                  setWsTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
                }
                onRunTab={(tab) => runWsTab(tab)}
                onOpenImport={(tbl) => setImportTable(tbl)}
                columns={currentColumns}
                indexes={currentIndexes}
                tableColumnsMap={tableColumnsMap}
                drawerOpen={drawerOpen}
                onToggleDrawer={() => setDrawerOpen((o) => !o)}
                onSchemaApplied={() => {
                  loadSchemaForTable(activeConnId, targetTable);
                  loadLogs();
                }}
                recentLogs={logs}
                retentionDays={retentionDays}
                onOpenAuditTab={() => setActiveTab('audit')}
                onInspectLog={setInspectedLog}
              />
            )}

            {activeTab === 'schema' && (
              <SchemaView
                connId={activeConnId}
                table={selectedTable}
                columns={tableColumnsMap[selectedTable] ?? []}
                indexes={tableIndexesMap[selectedTable] ?? []}
                foreignKeys={foreignKeys}
                ddl={tableDdl}
                onRefresh={() => {
                  loadSchemaForTable(activeConnId, selectedTable);
                  loadLogs();
                }}
              />
            )}

            {activeTab === 'audit' && (
              <AuditLogView
                logs={logs}
                retentionDays={retentionDays}
                onUpdateRetention={async (days) => {
                  const res = await api.setRetentionDays(days);
                  setRetentionDays(res.retentionDays);
                  loadLogs();
                }}
                onFilterChange={(f) => loadLogs(f)}
                onInspectLog={setInspectedLog}
              />
            )}

            {activeTab === 'connections' && (
              <ConnectionsView
                connections={connections}
                onChanged={loadConnections}
                onSelectConn={(id) => {
                  setActiveConnId(id);
                  setWsTabs([]);
                  setActiveTab('workspace');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <LogInspectModal
        log={inspectedLog}
        onClose={() => setInspectedLog(null)}
        onLoadToEditor={(sql) => {
          const id = `script-${Date.now()}`;
          const tab: WorkspaceTabItem = {
            id,
            kind: 'script',
            title: `恢复脚本`,
            tableName: selectedTable,
            sql,
            result: null,
            error: null,
          };
          setWsTabs((p) => [...p, tab]);
          setActiveWsTabId(id);
          setActiveTab('workspace');
        }}
      />

      <ImportModal
        open={Boolean(importTable)}
        onClose={() => setImportTable(null)}
        connId={activeConnId}
        table={importTable || ''}
        onImported={() => {
          if (currentWsTab?.kind === 'table') runWsTab(currentWsTab);
          loadLogs();
        }}
      />
    </div>
  );
}
