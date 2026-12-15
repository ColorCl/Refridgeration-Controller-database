# Controller catalogue · Rosmo Digital

A public catalogue of refrigeration controllers (Danfoss, Carel, Dixell, Eliwell, Wurm and more) for service technicians: manual links, parameter lists, alarm codes and a side-by-side compare. Static site, hosted on Vercel, with accounts through Supabase Auth.

## Files
- `index.html`: the whole site (catalogue, controller pages, compare). Loads `catalogue.json`.
- `catalogue.json`: all data, generated from `data/controller-catalogue-seed.xlsx`. Do not edit by hand.
- `convert.py`: turns the spreadsheet into `catalogue.json`.
- `auth.js`, `config.js`: registration with email confirmation, sign in, sign out, lost password and new password (Supabase Auth, PKCE flow). `vendor/` holds the Supabase client library v2.120.0 so the site has no script CDN.
- `vercel.json`: security headers.

## Adding or fixing data
1. Edit `data/controller-catalogue-seed.xlsx` (sheets Controllers, Parameters, Alarms).
2. Run `python3 -I convert.py data/controller-catalogue-seed.xlsx catalogue.json` (needs `openpyxl`).
3. Open a pull request. Vercel builds a preview for it; merging to `main` updates the live site.

Link policy in convert.py: only manufacturer and distributor domains become links. Mirror sites are shown as "third-party copy, not linked". Rows with verified = no show an "Unverified" label.

## Accounts setup (once)
1. Create a Supabase project. Copy the Project URL and the anon public key into `config.js`.
2. Supabase > Authentication > Sign In / Providers > Email: keep "Confirm email" on. Set minimum password length to 10 and turn on leaked password protection if your plan has it.
3. Supabase > Authentication > URL Configuration: set Site URL to the live address and add `https://<live address>/**` and `https://*-<vercel-team>.vercel.app/**` to Redirect URLs.
4. Optional but recommended: set up custom SMTP so emails come from a Rosmo Digital address and are not limited by Supabase's default email rate.

Supabase handles password hashing, rate limits on sign-in and email, and token refresh. The anon key in `config.js` is public by design.
