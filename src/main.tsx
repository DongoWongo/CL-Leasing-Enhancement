import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FluentProvider, MessageBar, MessageBarBody, MessageBarTitle, webLightTheme } from '@fluentui/react-components';
import { App } from './App';
import { createDataverseSource, findXrm } from './data/dataverse';
import { DataSource } from './data/types';

/** Inside CRM: real Xrm. Local `npm run dev` with VITE_DATAVERSE_URL: dev proxy. Otherwise: not connected. */
async function pickSource(): Promise<DataSource | null> {
  const xrm = findXrm();
  if (xrm) return createDataverseSource(xrm);
  // Opened directly on the CRM domain (e.g. the web resource URL): same-origin Web API with the CRM session.
  if (/\.dynamics\.com$/i.test(location.hostname)) {
    const { createDevXrm } = await import('./data/devXrm');
    return createDataverseSource(await createDevXrm(location.origin));
  }
  const org = import.meta.env.VITE_DATAVERSE_URL as string | undefined;
  if (import.meta.env.DEV && org) {
    const { createDevXrm } = await import('./data/devXrm');
    return createDataverseSource(await createDevXrm(org.replace(/\/+$/, '')), `Local dev · ${new URL(org).hostname}`);
  }
  return null;
}

/** Shown when the page is opened outside CRM with no local dev connection. */
function NotConnected() {
  return (
    <div style={{ padding: 16 }}>
      <MessageBar intent="warning">
        <MessageBarBody>
          <MessageBarTitle>Tenant Summary isn't connected to CRM.</MessageBarTitle>
          {import.meta.env.DEV
            ? 'For local development, set VITE_DATAVERSE_URL in .env.local, run az login, then restart npm run dev.'
            : 'Open Tenant Summary from the Sales Hub navigation.'}
        </MessageBarBody>
      </MessageBar>
    </div>
  );
}

// The page is light only, matching CRM.
document.body.style.background = '#f5f5f5';
document.documentElement.style.colorScheme = 'light';

pickSource().then((source) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <FluentProvider theme={webLightTheme} style={{ background: 'transparent', minHeight: '100%' }}>
        {source ? <App source={source} /> : <NotConnected />}
      </FluentProvider>
    </StrictMode>,
  ),
);
