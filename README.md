Commands to run:

npm ci (install libraries)

Set-Content .env.local "VITE_DATAVERSE_URL=https://ascentdev.crm5.dynamics.com" (Point local VITE preview to dev environment)

az login --allow-no-subscriptions (Sign in with CapitaLand Account. DEV server will ask Azure CLI for token to request queries. Only needed for testing. Live CRM has CRM user sign in credentials already)

npm run dev (Runs local app preview at //localhost:5173)
