Commands to run:

# Install libraries
npm ci

# Point local VITE preview to dev environment
Set-Content .env.local "VITE_DATAVERSE_URL=https://ascentdev.crm5.dynamics.com"

# Sign in with CapitaLand account
az login --allow-no-subscriptions (DEV server will ask Azure CLI for token to request queries. Only needed for testing. Live CRM has user sign in credentials already)

# Run local preview
npm run dev (Runs local app preview at //localhost:5173)

# Stack versions and security notes

- Vite 7.3.8 or later. Fixes CVE-2026-140097 (dev server remote code execution, only when exposed to the network with --host / server.host). Do not add --host or server.host; the dev server must stay on localhost.
- write-excel-file 4.1.1, pinned exactly. Its only dependency is fflate. Do not upgrade to 4.1.2+ without review (newer releases add a Node zip dependency) and never run `npm audit fix --force`.
- December 2026: npm audit flagged cross-spawn (critical, Windows command injection) and 6 moderate issues in write-excel-file 2.3.10's Node-only zip chain (archiver, archiver-utils, zip-stream, glob, minimatch). `npm audit fix` updated cross-spawn and the upgrade to write-excel-file 4.1.1 removed the chain. npm audit now reports 0 vulnerabilities.
