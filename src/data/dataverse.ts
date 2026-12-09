/* Dataverse data source. Runs inside the CRM session, so every request uses the
   signed-in user's own security roles (no credentials in code). FetchXML is used
   because it supports filtering on the tenant's name through a link-entity and
   distinct-count aggregates for the overview. */
import {
  DataError, DataSource, LeaseRow, NOT_SPECIFIED, Overview, PAGE_SIZE, RecordKind, ROW_CAP,
  SearchQuery, SearchResult, TenantSuggestion,
} from './types';

const FV = '@OData.Community.Display.V1.FormattedValue';
const ENTITY = 'cl_tenantsummary';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function findXrm(): any | null {
  const w = window as any;
  if (w.Xrm?.WebApi) return w.Xrm;
  try {
    if (w.parent && w.parent !== w && w.parent.Xrm?.WebApi) return w.parent.Xrm;
  } catch {
    /* cross-origin parent: not inside CRM */
  }
  return null;
}

/** Escape text for an XML attribute value. */
function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Escape FetchXML "like" wildcards so user text is matched literally. */
function likeLiteral(s: string): string {
  return s.replace(/\[/g, '[[]').replace(/%/g, '[%]').replace(/_/g, '[_]');
}

function guid(s: string): string {
  if (!/^[0-9a-fA-F-]{36}$/.test(s)) throw new DataError('other', 'Invalid record ID.');
  return s;
}

const activeOnly = (includeInactive: boolean) =>
  includeInactive ? '' : '<filter><condition attribute="statecode" operator="eq" value="0"/></filter>';

const nameFilter = (text: string) =>
  `<link-entity name="account" from="accountid" to="cl_tenant" link-type="inner" alias="acc">` +
  `<filter><condition attribute="name" operator="like" value="%${xml(likeLiteral(text.trim()))}%"/></filter></link-entity>`;

const lookupIs = (attribute: string, id: string) =>
  `<filter><condition attribute="${attribute}" operator="eq" value="${guid(id)}"/></filter>`;

function queryFilter(q: SearchQuery): string {
  switch (q.kind) {
    case 'tenant': return lookupIs('cl_tenant', q.tenantId);
    case 'building': return lookupIs('cl_building', q.id);
    case 'country': return lookupIs('cl_country', q.id);
    case 'text': return nameFilter(q.text);
    case 'all': return '';
  }
}

const LEASE_COLUMNS =
  `<attribute name="cl_tenantsummaryid"/><attribute name="cl_leaserefno"/><attribute name="cl_units"/>` +
  `<attribute name="cl_tenant"/><attribute name="cl_building"/><attribute name="cl_country"/><attribute name="statecode"/>`;

/** Dataverse returns the paging cookie wrapped and URL-encoded twice; FetchXML wants the inner cookie. */
function nextPageCookie(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  const m = /pagingcookie="([^"]*)"/i.exec(raw);
  if (m) {
    try {
      return decodeURIComponent(decodeURIComponent(m[1]));
    } catch {
      return null;
    }
  }
  return raw.trim().startsWith('<cookie') ? raw : null;
}

export function createDataverseSource(xrm: any, badge?: string): DataSource {
  async function fetchXml(fx: string): Promise<{ entities: any[]; cookie: unknown }> {
    try {
      const res = await xrm.WebApi.retrieveMultipleRecords(ENTITY, '?fetchXml=' + encodeURIComponent(fx));
      return { entities: res.entities ?? [], cookie: res.fetchXmlPagingCookie };
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const code = e?.errorCode;
      // 0x80040220 = missing privilege
      if (code === -2147220960 || /privilege|not have permission|prvRead/i.test(msg)) {
        throw new DataError('forbidden', msg);
      }
      throw new DataError('other', msg);
    }
  }

  return {
    badge,

    userName() {
      try {
        return xrm.Utility.getGlobalContext().userSettings.userName ?? '';
      } catch {
        return '';
      }
    },

    async getOverview(): Promise<Overview> {
      const totals = await fetchXml(
        `<fetch aggregate="true"><entity name="${ENTITY}">` +
          `<attribute name="cl_tenantsummaryid" alias="leases" aggregate="count"/>` +
          `<attribute name="cl_tenant" alias="tenants" aggregate="countcolumn" distinct="true"/>` +
          `<attribute name="cl_building" alias="buildings" aggregate="countcolumn" distinct="true"/>` +
          `<attribute name="cl_country" alias="countries" aggregate="countcolumn" distinct="true"/>` +
          activeOnly(false) +
          `</entity></fetch>`,
      );
      const byCountry = await fetchXml(
        `<fetch aggregate="true"><entity name="${ENTITY}">` +
          `<attribute name="cl_country" alias="country" groupby="true"/>` +
          `<attribute name="cl_tenantsummaryid" alias="leases" aggregate="count"/>` +
          activeOnly(false) +
          `</entity></fetch>`,
      );
      const t = totals.entities[0] ?? {};
      return {
        tenants: Number(t.tenants ?? 0),
        buildings: Number(t.buildings ?? 0),
        countries: Number(t.countries ?? 0),
        activeLeases: Number(t.leases ?? 0),
        byCountry: byCountry.entities
          .map((r) => ({
            id: (r.country as string) ?? null,
            name: (r['country' + FV] as string) || NOT_SPECIFIED,
            leases: Number(r.leases ?? 0),
          }))
          .sort((a, b) => b.leases - a.leases),
      };
    },

    async suggestTenants(text, includeInactive): Promise<TenantSuggestion[]> {
      if (text.trim().length < 2) return [];
      const res = await fetchXml(
        `<fetch aggregate="true"><entity name="${ENTITY}">` +
          `<attribute name="cl_tenant" alias="tenant" groupby="true"/>` +
          `<attribute name="cl_tenantsummaryid" alias="leases" aggregate="count"/>` +
          activeOnly(includeInactive) +
          nameFilter(text) +
          `</entity></fetch>`,
      );
      return res.entities
        .filter((r) => r.tenant)
        .map((r) => ({ id: r.tenant as string, name: (r['tenant' + FV] as string) ?? '', leaseCount: Number(r.leases ?? 0) }));
    },

    async search(query: SearchQuery, includeInactive: boolean): Promise<SearchResult> {
      // Ordered by the primary key so paging is stable; the table sorts on screen.
      const inner = LEASE_COLUMNS + activeOnly(includeInactive) + queryFilter(query) + `<order attribute="cl_tenantsummaryid"/>`;
      const entities: any[] = [];
      const seen = new Set<string>();
      let cookie: string | null = null;
      let more = false;
      for (let page = 1; ; page++) {
        const paging = page === 1 ? '' : ` page="${page}"` + (cookie ? ` paging-cookie="${xml(cookie)}"` : '');
        const res = await fetchXml(`<fetch count="${PAGE_SIZE}"${paging}><entity name="${ENTITY}">${inner}</entity></fetch>`);
        const fresh = res.entities.filter((r) => !seen.has(r.cl_tenantsummaryid));
        fresh.forEach((r) => seen.add(r.cl_tenantsummaryid));
        entities.push(...fresh);
        // A full page means there may be more, even if CRM sent no paging cookie, so always ask for the
        // next one. A full page that repeats rows means paging isn't working: stop and warn (truncated).
        more = res.entities.length > 0 && (res.entities.length >= PAGE_SIZE || Boolean(res.cookie));
        if (!more || fresh.length < res.entities.length) break;
        if (entities.length > ROW_CAP) break;
        cookie = nextPageCookie(res.cookie);
      }
      const rows: LeaseRow[] = entities.slice(0, ROW_CAP).map((r) => ({
        id: r.cl_tenantsummaryid,
        leaseRef: r.cl_leaserefno ?? null,
        units: r.cl_units ?? null,
        tenantId: r._cl_tenant_value ?? null,
        tenantName: r['_cl_tenant_value' + FV] ?? NOT_SPECIFIED,
        buildingId: r._cl_building_value ?? null,
        buildingName: r['_cl_building_value' + FV] ?? NOT_SPECIFIED,
        countryId: r._cl_country_value ?? null,
        countryName: r['_cl_country_value' + FV] ?? NOT_SPECIFIED,
        active: r.statecode === 0,
      }));
      return { rows, truncated: more || entities.length > ROW_CAP };
    },

    async canExport(): Promise<boolean> {
      // Mirrors the CRM's own "Export to Excel" privilege. If it cannot be
      // determined, export stays available (the data is non-confidential).
      try {
        const held: string[] = xrm.Utility.getGlobalContext().userSettings.securityRolePrivileges ?? [];
        if (!held.length) return true;
        const res = await xrm.WebApi.retrieveMultipleRecords('privilege', "?$select=privilegeid&$filter=name eq 'prvExportToExcel'");
        const id: string | undefined = res.entities?.[0]?.privilegeid;
        if (!id) return true;
        return held.some((p) => p.toLowerCase() === id.toLowerCase());
      } catch {
        return true;
      }
    },

    openRecord(kind: RecordKind, id: string) {
      // Side pane keeps this page (and the user's search) in place.
      const page = { pageType: 'entityrecord', entityName: kind, entityId: id };
      const opts = { target: 2, position: 2, width: { value: 45, unit: '%' } };
      Promise.resolve(xrm.Navigation.navigateTo(page, opts)).catch(() =>
        xrm.Navigation.openForm({ entityName: kind, entityId: id, openInNewWindow: true }),
      );
    },
  };
}
