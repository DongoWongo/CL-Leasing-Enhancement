import writeXlsxFile from 'write-excel-file';
import { LeaseRow } from './data/types';

export interface ExportColumn {
  label: string;
  width: number;
  wrap?: boolean;
}

/** A table exactly as shown on screen (filters and order applied), ready for export. */
export interface ExportTable {
  /** What is shown, e.g. "Kopi Lane Pte. Ltd." or "All tenants". */
  title: string;
  columns: ExportColumn[];
  rows: (string | number)[][];
  filters: string;
}

export interface ExportInfo {
  includeInactive: boolean;
  exportedBy: string;
}

const HEADER = { fontWeight: 'bold' as const, backgroundColor: '#DCE8F1' };

function stamp(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function exportFileName(label: string, d = new Date()) {
  const safe = label.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return `Tenant Summary - ${safe} - ${stamp(d)}.xlsx`;
}

/** Lease rows always export with every column, including Status. */
export function leaseTable(title: string, rows: LeaseRow[], filters: string): ExportTable {
  return {
    title,
    filters,
    columns: [
      { label: 'Tenant', width: 38 },
      { label: 'Building', width: 28 },
      { label: 'Country', width: 14 },
      { label: 'Units', width: 22, wrap: true },
      { label: 'Lease Ref No.', width: 16 },
      { label: 'Status', width: 10 },
    ],
    rows: rows.map((r) => [r.tenantName, r.buildingName, r.countryName, r.units ?? '', r.leaseRef ?? '', r.active ? 'Active' : 'Inactive']),
  };
}

/** Builds the workbook: sheet 1 is the table as shown, sheet 2 records what was exported. */
export async function buildWorkbook(table: ExportTable, info: ExportInfo): Promise<Blob> {
  const data = [
    table.columns.map((c) => ({ value: c.label, ...HEADER })),
    ...table.rows.map((row) =>
      row.map((v, i) => (typeof v === 'number' ? { value: v, type: Number } : { value: v, ...(table.columns[i]?.wrap ? { wrap: true } : {}) })),
    ),
  ];
  const details = [
    [{ value: 'Item', ...HEADER }, { value: 'Value', ...HEADER }],
    [{ value: 'View' }, { value: table.title }],
    [{ value: 'Filters' }, { value: table.filters || 'None' }],
    [{ value: 'Leases included' }, { value: info.includeInactive ? 'Active and inactive' : 'Active only' }],
    [{ value: 'Rows' }, { value: table.rows.length, type: Number }],
    [{ value: 'Exported by' }, { value: info.exportedBy || '' }],
    [{ value: 'Exported on' }, { value: new Date().toLocaleString('en-SG') }],
    [{ value: 'Source' }, { value: 'CRM Tenant Summary (non-confidential lease data)' }],
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await (writeXlsxFile as any)([data, details], {
    sheets: ['Tenant Summary', 'Export details'],
    columns: [table.columns.map((c) => ({ width: c.width })), [{ width: 18 }, { width: 60 }]],
    stickyRowsCount: 1,
  });
  return blob as Blob;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
