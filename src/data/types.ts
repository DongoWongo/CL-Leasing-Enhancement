/** One Tenant Summary row (one lease), already flattened for display. */
export interface LeaseRow {
  id: string;
  leaseRef: string | null;
  units: string | null;
  tenantId: string | null;
  tenantName: string;
  buildingId: string | null;
  buildingName: string;
  countryId: string | null;
  countryName: string;
  active: boolean;
}

export interface TenantSuggestion {
  id: string;
  name: string;
  leaseCount: number;
}

export interface Overview {
  tenants: number;
  buildings: number;
  countries: number;
  activeLeases: number;
  byCountry: { id: string | null; name: string; leases: number }[];
}

/** Which leases the results table shows: one tenant (picked from suggestions), every tenant whose
    name contains the text, one building or country (drill-down from a list), or every lease. */
export type SearchQuery =
  | { kind: 'tenant'; tenantId: string; label: string }
  | { kind: 'text'; text: string; label: string }
  | { kind: 'building' | 'country'; id: string; label: string }
  | { kind: 'all'; label: string };

export const ALL_LEASES: SearchQuery = { kind: 'all', label: 'All leases' };

/** Identifies a query, e.g. to spot duplicates in recent searches. */
export function queryKey(q: SearchQuery): string {
  switch (q.kind) {
    case 'tenant': return `tenant:${q.tenantId}`;
    case 'text': return `text:${q.text.toLowerCase()}`;
    case 'building':
    case 'country': return `${q.kind}:${q.id}`;
    case 'all': return 'all';
  }
}

/** Lists opened from the landing cards: one row per tenant, building or country, with counts. */
export type ListKind = 'tenants' | 'buildings' | 'countries';

export interface SearchResult {
  rows: LeaseRow[];
  /** True when the result hit the row cap and some rows were not returned. */
  truncated: boolean;
}

export type RecordKind = 'account' | 'hsl_property';

export interface DataSource {
  /** Optional label shown in the command bar (e.g. local dev connection). */
  badge?: string;
  getOverview(): Promise<Overview>;
  suggestTenants(text: string, includeInactive: boolean): Promise<TenantSuggestion[]>;
  search(query: SearchQuery, includeInactive: boolean): Promise<SearchResult>;
  /** Whether the user holds the CRM "Export to Excel" privilege. */
  canExport(): Promise<boolean>;
  openRecord(kind: RecordKind, id: string): void;
  userName(): string;
}

export class DataError extends Error {
  constructor(public kind: 'forbidden' | 'other', message: string) {
    super(message);
  }
}

export const NOT_SPECIFIED = '(Not specified)';
/** Rows per request (Dataverse maximum). Larger results are fetched page by page. */
export const PAGE_SIZE = 5000;
/** Safety limit on rows loaded into the page (PROD has just over 5,000 leases). */
export const ROW_CAP = 50000;
