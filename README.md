# Rate-Calc

Prototype rate calculator for the Freight Plus rate card. Static front end (`index.html`, `app.js`) that reads the active rate card from the central Supabase database (Autopilot, `core` schema).

## Access
- Sign in with the owner's Supabase Auth account (email and password).
- Rate tables are protected by row level security. The browser uses only the publishable key.
- **Before relying on the lock:** in the Supabase dashboard, turn off email sign-ups (Authentication > Sign In / Providers) so nobody else can create an account.

## Run locally
Open `index.html` in a browser, or serve the folder with any static server.

## Known gaps (prototype)
- FAF band table not loaded, so FAF is not applied to quotes.
- Only the basic basis types are priced (pallet, job, km, hour). Cubic, tonne and carton rates are not in the database yet.
- The rate card is a draft from `2025 Rate Cards (1).xlsx` and must be checked before use.
- The `core` schema must be exposed to the Supabase API (Settings > API > Exposed schemas) for the page to read it.
