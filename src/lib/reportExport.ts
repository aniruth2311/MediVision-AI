export function generateCsvContent<T extends Record<string, string | number | boolean | null | undefined>>(
  rows: T[],
  columns: { key: keyof T; label: string }[],
): string {
  const escape = (val: unknown): string => {
    const str = val == null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = columns.map((col) => escape(col.label)).join(',');
  const body = rows.map((row) => columns.map((col) => escape(row[col.key])).join(',')).join('\n');
  return `${header}\n${body}`;
}

export function triggerDownload(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
