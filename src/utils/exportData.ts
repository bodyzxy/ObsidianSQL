function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportAsCsv(table: string, columns: string[], rows: Record<string, unknown>[]) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map(esc).join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))];
  downloadBlob(`${table || 'export'}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
}

export function exportAsJson(table: string, rows: Record<string, unknown>[]) {
  downloadBlob(`${table || 'export'}.json`, JSON.stringify(rows, null, 2), 'application/json');
}

export function exportAsSql(table: string, columns: string[], rows: Record<string, unknown>[]) {
  const tbl = table || 'exported_table';
  const colList = columns.join(', ');
  const stmts = rows.map((r) => {
    const vals = columns
      .map((c) => {
        const v = r[c];
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number') return String(v);
        return `'${String(v).replace(/'/g, "''")}'`;
      })
      .join(', ');
    return `INSERT INTO ${tbl} (${colList}) VALUES (${vals});`;
  });
  downloadBlob(`${tbl}.sql`, stmts.join('\n'), 'text/sql;charset=utf-8');
}
