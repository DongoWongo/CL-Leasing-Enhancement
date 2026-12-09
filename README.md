Commands to run:

# Install libraries
npm ci

# Point local VITE preview to dev environment
Set-Content .env.local "VITE_DATAVERSE_URL=https://ascentdev.crm5.dynamics.com"

# Sign in with CapitaLand account
az login --allow-no-subscriptions (DEV server will ask Azure CLI for token to request queries. Only needed for testing. Live CRM has user sign in credentials already)

# Run local preview
npm run dev (Runs local app preview at //localhost:5173)
