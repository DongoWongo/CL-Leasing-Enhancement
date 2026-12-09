import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';

/* Local dev against real Dataverse (optional).
   Set VITE_DATAVERSE_URL in .env.local and sign in with `az login`. The dev server
   forwards /api/data/* to Dataverse and adds your Azure CLI access token. The token
   stays in this Node process; it is never sent to the browser or written to disk. */
function tokenProvider(orgUrl: string) {
  let token = '';
  let expires = 0;
  return () => {
    if (token && Date.now() < expires - 5 * 60_000) return token;
    const out = execSync(`az account get-access-token --resource ${orgUrl} -o json`, { encoding: 'utf8' });
    const j = JSON.parse(out);
    token = j.accessToken;
    expires = j.expires_on ? Number(j.expires_on) * 1000 : new Date(j.expiresOn).getTime();
    return token;
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const org = (env.VITE_DATAVERSE_URL ?? '').replace(/\/+$/, '');
  const getToken = org ? tokenProvider(org) : null;

  return {
    // Builds one self-contained HTML file (all JS/CSS inlined) for upload as a
    // single HTML web resource.
    plugins: [react(), viteSingleFile()],
    base: './',
    build: { outDir: 'dist', target: 'es2020', chunkSizeWarningLimit: 5000 },
    server: getToken
      ? {
          proxy: {
            '/api/data': {
              target: org,
              changeOrigin: true,
              secure: true,
              configure(proxy) {
                proxy.on('proxyReq', (req) => {
                  try {
                    req.setHeader('Authorization', `Bearer ${getToken()}`);
                  } catch (e) {
                    console.error('\n[dev] Could not get a Dataverse token. Run `az login` (and check VITE_DATAVERSE_URL).\n', String(e));
                  }
                  req.removeHeader('cookie');
                  req.removeHeader('origin');
                  req.removeHeader('referer');
                });
              },
            },
          },
        }
      : undefined,
  };
});
