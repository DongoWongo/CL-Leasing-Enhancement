/* Minimal stand-in for the parts of Xrm the page uses, calling /api/data directly.
   Used in two cases:
   1. The page is opened on the CRM domain without Xrm (e.g. the web resource's own
      URL): same-origin requests carry the user's CRM session.
   2. Local `npm run dev`: the Vite dev server forwards /api/data to Dataverse with
      your Azure CLI token (see vite.config.ts).
   Either way, results respect the signed-in user's security roles. */

const SET_NAMES: Record<string, string> = {
  cl_tenantsummary: 'cl_tenantsummaries',
  privilege: 'privileges',
  account: 'accounts',
  systemuser: 'systemusers',
};

const HEADERS = {
  Accept: 'application/json',
  'OData-MaxVersion': '4.0',
  'OData-Version': '4.0',
  Prefer: 'odata.include-annotations="*"',
};

/* eslint-disable @typescript-eslint/no-explicit-any */
async function get(path: string): Promise<any> {
  const res = await fetch('/api/data/v9.2/' + path, { headers: HEADERS });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err: any = new Error(body?.error?.message ?? `${res.status} ${res.statusText}`);
    const code = body?.error?.code;
    if (typeof code === 'string' && /^0x[0-9a-f]+$/i.test(code)) err.errorCode = parseInt(code, 16) | 0;
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function createDevXrm(orgUrl: string): Promise<any> {
  let userName = '';
  try {
    const me = await get('WhoAmI');
    const u = await get(`systemusers(${me.UserId})?$select=fullname`);
    userName = u.fullname ?? '';
  } catch (e) {
    console.error('[dev] Could not reach Dataverse through the dev proxy. Check the terminal running "npm run dev".', e);
  }

  const openRecord = (entityName: string, entityId: string) =>
    window.open(`${orgUrl}/main.aspx?pagetype=entityrecord&etn=${entityName}&id=${entityId}`, '_blank', 'noopener');

  return {
    WebApi: {
      async retrieveMultipleRecords(entity: string, options: string) {
        const set = SET_NAMES[entity];
        if (!set) throw new Error(`[dev] Add the entity set name for "${entity}" to SET_NAMES in devXrm.ts`);
        const j = await get(set + options);
        // Like Xrm.WebApi, only return a paging cookie when there are more records.
        const more = j['@Microsoft.Dynamics.CRM.morerecords'];
        return {
          entities: j.value ?? [],
          nextLink: j['@odata.nextLink'],
          fetchXmlPagingCookie: more === false ? undefined : j['@Microsoft.Dynamics.CRM.fetchxmlpagingcookie'],
        };
      },
    },
    Utility: {
      // Privileges are not available here, so export is always enabled in local dev.
      getGlobalContext: () => ({ userSettings: { userName, securityRolePrivileges: [] } }),
    },
    Navigation: {
      navigateTo: async (page: any) => openRecord(page.entityName, page.entityId),
      openForm: (o: any) => openRecord(o.entityName, o.entityId),
    },
  };
}
