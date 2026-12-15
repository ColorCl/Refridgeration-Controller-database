# Controller catalogue · Rosmo Digital

A public catalogue of refrigeration controllers (Danfoss, Carel, Dixell, Eliwell, Wurm and more) for service technicians: manual links, parameter lists, alarm codes and a side-by-side compare. Static site, hosted on Vercel, with accounts through Supabase Auth.

## Files
- `public/`: the site that Vercel serves. `index.html` (catalogue, controller pages, compare), `auth.js` (welcome page, sign in, register, lost password), `config.js` (Supabase URL and publishable key), `stats.json` (public counts for the welcome page), `vendor/` (Supabase client library, so the site has no script CDN).
- `private/catalogue.json`: all catalogue data. Not public: only `api/catalogue.js` reads it.
- `api/catalogue.js`: Vercel function. Checks the visitor's Supabase session (signed in, email confirmed) and only then returns the data.
- `data/controller-catalogue-seed.xlsx`: the source spreadsheet.
- `convert.py`: turns the spreadsheet into `private/catalogue.json` and `public/stats.json`.
- `vercel.json`: serves `public/` only, bundles `private/` with the function, and sets security headers.

Visitors who are not signed in see only the welcome page. Catalogue data is never sent to them.

## Adding or fixing data
1. Edit `data/controller-catalogue-seed.xlsx` (sheets Controllers, Parameters, Alarms).
2. Run `python3 -I convert.py data/controller-catalogue-seed.xlsx private/catalogue.json public/stats.json` (needs `openpyxl`).
3. Open a pull request. Merging to `main` updates the live site.

### Parameter lists and alarm codes from manuals
`data/extracts/<controller_id>.txt` holds parameter lists, alarm codes and the "How to enter the parameter menu" text read from each controller's official manual (format described in `tools/merge_extracts.py`). `data/extracts/GAPS.txt` lists what could not be read. To load them into the spreadsheet:
`python3 -I tools/merge_extracts.py data/controller-catalogue-seed.xlsx data/extracts`, then run `convert.py` as above. These rows get `verified = auto` and show an "Auto-extracted" label with a link to the manual until someone proofreads them and sets `verified = yes`. Controllers that already had a reviewed list keep it; only parameters that are not in that list yet, new alarm codes and the access text are added.

Link policy in convert.py: only manufacturer and distributor domains become links. Mirror sites are shown as "third-party copy, not linked". Rows with verified = no show an "Unverified" label.

## Accounts setup (once)
1. Create a Supabase project. Copy the Project URL and the anon public key into `config.js`.
2. Supabase > Authentication > Sign In / Providers > Email: keep "Confirm email" on. Set minimum password length to 10 and turn on leaked password protection if your plan has it.
3. Supabase > Authentication > URL Configuration: set Site URL to the live address and add `https://<live address>/**` and `https://*-<vercel-team>.vercel.app/**` to Redirect URLs.
4. Optional but recommended: set up custom SMTP so emails come from a Rosmo Digital address and are not limited by Supabase's default email rate.

Supabase handles password hashing, rate limits on sign-in and email, and token refresh. The anon key in `config.js` is public by design.
