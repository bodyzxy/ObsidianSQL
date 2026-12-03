import fs from 'node:fs';
import path from 'node:path';
import type { ConnectionConfig } from './adapters/types.ts';

const CONN_FILE = path.join(
  process.env.OBSIDIAN_DATA_DIR || path.resolve(process.cwd(), 'data'),
  'connections.json'
);

export function loadConnections(): ConnectionConfig[] {
  if (!fs.existsSync(CONN_FILE)) {
    saveConnections([]);
    return [];
  }
  const raw = fs.readFileSync(CONN_FILE, 'utf-8');
  return JSON.parse(raw) as ConnectionConfig[];
}

export function saveConnections(list: ConnectionConfig[]): void {
  fs.mkdirSync(path.dirname(CONN_FILE), { recursive: true });
  fs.writeFileSync(CONN_FILE, JSON.stringify(list, null, 2), 'utf-8');
}

export function getConnectionById(id: string): ConnectionConfig | undefined {
  return loadConnections().find((c) => c.id === id);
}
